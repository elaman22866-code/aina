import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, type ScrollViewInstance, Share, StyleSheet, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { Icon } from '@/components/icon';
import { Illustration } from '@/components/illustration';
import { FitBanner } from '@/components/fit-banner';
import { SEAL_IMPACT_MS } from '@/components/score-ring';
import { ForWhom } from '@/components/for-whom';
import { Pill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { riskLabelKey } from '@/components/score-badge';
import { HeaderButton, ScreenHeader } from '@/components/screen-hero';
import { ProductSkeleton } from '@/components/skeleton';
import { TabBar } from '@/components/tabs';
import { ThemedText } from '@/components/themed-text';
import { Button, CenteredState } from '@/components/ui';
import { SERVER_ENABLED } from '@/constants';
import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { NetworkError } from '@/lib/api';
import { listScans, saveScan } from '@/lib/db';
import { hasFavorite, toggleFavorite } from '@/lib/favorites';
import { fitFor } from '@/lib/fit';
import { flaggedIngredients, ingredientTitle } from '@/lib/ingredient-summary';
import { cachedProduct, isLocalCard, lookupBarcode, refreshProduct } from '@/lib/products';
import { syncHistory } from '@/lib/sync';
import type { Analysis, Ingredient, ProductCard } from '@/lib/types';
import { motion, spacing, springs, usePalette, useTints } from '@/theme';

import { AboutProduct } from './about';
import { Alternatives } from './alternatives';
import { CareLink } from './care-link';
import { CompositionView } from './composition';
import { DetailSheet } from './detail-sheet';
import { ForMeTab } from './for-me';
import { HealthTab } from './health';
import { RegistryNotice } from './registry-notice';
import { ChecksLine, FactsTable, HalalLine, ProductHead } from './summary';
import { WhereToBuy } from './where-to-buy';

type State =
  | { kind: 'loading' }
  | { kind: 'card'; card: ProductCard; offline: boolean }
  | { kind: 'not-found'; barcode: string; pending: boolean; preview: Analysis | null }
  | { kind: 'error'; barcode: string | null };

type Tab = 'forMe' | 'health' | 'composition';

/**
 * Карточка продукта по штрихкоду (после скана) или по id (из истории и поиска).
 * Карточка из кэша телефона показывается мгновенно, затем обновляется из сети.
 */
export function ProductScreen({ barcode, id, scannedAt }: { barcode?: string; id?: string; scannedAt?: number }) {
  const t = useT();
  const { profile, checks } = useProfile();
  const { userId } = useAuth();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [tab, setTab] = useState<Tab>('forMe');
  const [detail, setDetail] = useState<Ingredient | null>(null);
  const [saved, setSaved] = useState(false);
  const [checksCount, setChecksCount] = useState(0);
  const [scroller, setScroller] = useState<ScrollViewInstance | null>(null);
  const [tabsY, setTabsY] = useState(0);
  const recorded = useRef(false);

  const countChecks = useCallback((code: string) => {
    listScans()
      .then((scans) => setChecksCount(scans.filter((scan) => scan.barcode === code).length))
      .catch(() => {});
  }, []);

  // Скан записывается в историю один раз, с оценкой, которую пользователь увидел.
  const record = useCallback(
    (card: ProductCard) => {
      if (recorded.current || !barcode) return;
      recorded.current = true;
      saveScan({
        mode: 'barcode',
        barcode,
        product_id: card.id,
        submission_id: null,
        name: card.name,
        score: card.classification.score,
        risk: card.classification.overall,
        recognition_ms: scannedAt ? Date.now() - scannedAt : null,
      })
        .then(() => {
          countChecks(barcode);
          return syncHistory();
        })
        .catch(() => {});
    },
    [barcode, scannedAt, countChecks],
  );

  // Кнопка «Повторить» просто увеличивает счётчик: загрузка живёт в эффекте и сама себя отменяет.
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let alive = true;
    const show = (next: State) => {
      if (alive) setState(next);
    };

    (async () => {
      const cached = await cachedProduct(barcode ? { barcode } : { id }, profile.lang).catch(() => null);
      if (!alive) return;
      if (cached) show({ kind: 'card', card: cached, offline: false });

      // Свою карточку не перезаписываем данными из сети: состав пользователь проверил сам.
      if (cached && isLocalCard(cached)) {
        if (barcode) record(cached);
        return;
      }

      try {
        if (barcode) {
          const result = await lookupBarcode(barcode, profile.lang);
          if (result.found) {
            show({ kind: 'card', card: result.card, offline: false });
            record(result.card);
          } else if (cached) {
            record(cached);
          } else {
            show({ kind: 'not-found', barcode: result.barcode, pending: result.pending, preview: result.preview });
          }
        } else if (id) {
          const fresh = await refreshProduct(id, profile.lang);
          if (fresh) show({ kind: 'card', card: fresh, offline: false });
          else if (!cached && id.startsWith('off:')) {
            // Товар из поиска или ответа ассистента, ещё не открытый на этом телефоне: ищем по штрихкоду
            // (сначала в каталоге). В историю сканов не пишем — его не сканировали.
            const result = await lookupBarcode(id.slice('off:'.length), profile.lang);
            if (result.found) show({ kind: 'card', card: result.card, offline: false });
            else show({ kind: 'not-found', barcode: result.barcode, pending: result.pending, preview: result.preview });
          } else if (!cached) show({ kind: 'error', barcode: null });
        }
      } catch (error) {
        if (cached) {
          show({ kind: 'card', card: cached, offline: error instanceof NetworkError });
          if (barcode) record(cached);
        } else {
          show({ kind: 'error', barcode: barcode ?? null });
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [barcode, id, profile.lang, record, attempt]);

  const card = state.kind === 'card' ? state.card : null;

  useEffect(() => {
    if (!card?.barcode) return;
    hasFavorite(card.barcode).then(setSaved).catch(() => {});
    countChecks(card.barcode);
  }, [card?.barcode, countChecks]);

  // Вердикт пересчитывается только когда меняется товар или чьи отметки проверяем, а не на каждый рендер.
  const fit = useMemo(() => (card ? fitFor(checks, card) : null), [card, checks]);

  // У полки человек часто не смотрит на экран: «не подходит» должно чувствоваться рукой.
  // Только сразу после скана и только один раз — открытие из истории не вибрирует.
  // Вибрация — в момент, когда «печать вердикта» (кольцо оценки) касается плашки: рука и глаз вместе.
  const buzzed = useRef(false);
  useEffect(() => {
    if (!scannedAt || !fit || buzzed.current || fit.verdict === 'unknown') return;
    // Без профиля личного вердикта нет — вибрируем только на красный состав.
    if (!fit.personalized && fit.composition !== 'red') return;
    const type = {
      avoid: Haptics.NotificationFeedbackType.Error,
      caution: Haptics.NotificationFeedbackType.Warning,
      ok: Haptics.NotificationFeedbackType.Success,
    }[fit.verdict];
    // Отметка — внутри таймера: если эффект перезапустится до удара, вибрация не потеряется.
    const timer = setTimeout(() => {
      buzzed.current = true;
      Haptics.notificationAsync(type).catch(() => {});
    }, SEAL_IMPACT_MS);
    return () => clearTimeout(timer);
  }, [fit, scannedAt]);

  const photographIngredients = (code: string) =>
    router.replace({ pathname: '/scanner', params: { mode: 'ingredients', barcode: code } });

  if (state.kind === 'loading') {
    return (
      <Screen>
        <ProductSkeleton />
      </Screen>
    );
  }

  if (state.kind === 'error') {
    return (
      <Screen>
        <CenteredState title={SERVER_ENABLED ? t('networkError') : t('networkErrorLocal')}>
          <Button title={t('retry')} onPress={retry} />
          {state.barcode ? (
            <Button
              title={t('scanIngredients')}
              variant="secondary"
              onPress={() => photographIngredients(state.barcode!)}
            />
          ) : null}
        </CenteredState>
      </Screen>
    );
  }

  if (state.kind === 'not-found') {
    return (
      <Screen>
        <ScrollView contentContainerStyle={styles.plainContent}>
          <View style={styles.notFound}>
            <View style={styles.notFoundArt}>
              <Illustration name="not-found" size={150} breathe />
            </View>
            <ThemedText variant="title2">{state.pending ? t('pendingTitle') : t('notFoundTitle')}</ThemedText>
            <ThemedText tone="muted">
              {state.pending ? t('pendingText') : SERVER_ENABLED ? t('notFoundText') : t('notFoundTextLocal')}
            </ThemedText>
            <Button title={t('scanIngredients')} onPress={() => photographIngredients(state.barcode)} />
          </View>
          {state.preview ? <CompositionView analysis={state.preview} /> : null}
        </ScrollView>
      </Screen>
    );
  }

  const { offline } = state;
  const sourceLabel = card!.facts
    ? t('sourceCatalog')
    : ({ off: t('sourceOff'), local: t('sourceLocal') }[card!.source as string] ?? t('sourceCommunity'));
  const flagged = flaggedIngredients(card!.ingredients).slice(0, 3).map(ingredientTitle).join(', ');

  const showTab = (next: Tab) => {
    setTab(next);
    scroller?.scrollTo({ y: Math.max(0, tabsY - spacing.md), animated: true });
  };

  const share = () => {
    const { score, overall } = card!.classification;
    Share.share({
      message: t('productShareText', {
        name: card!.name ?? '',
        verdict: [score != null ? t('fitScore', { score }) : null, t(riskLabelKey(overall))].filter(Boolean).join('. '),
        barcode: card!.barcode ?? '—',
      }),
    }).catch(() => {});
  };

  return (
    <Screen right={<HeaderButton icon="share" label={t('productShare')} onPress={share} />}>
      <ScrollView ref={setScroller} contentContainerStyle={styles.content}>
        {offline ? (
          <ThemedText variant="footnote" tone="muted" style={styles.center}>
            {t('offlineCached')}
          </ThemedText>
        ) : null}

        <ProductHead
          key={card!.images.front ?? 'none'}
          card={card!}
          enter={!ZOOM_FROM_LIST || !!scannedAt}
          favorite={
            card!.barcode ? (
              <FavoriteButton
                saved={saved}
                label={t(saved ? 'favoriteRemove' : 'favoriteAdd')}
                onToggle={() => toggleFavorite(card!, userId).then(setSaved)}
              />
            ) : null
          }
        />

        {/* Ответ — сразу под названием: ради него товар и сканировали. Новые блоки сюда не вставлять. */}
        <ForWhom />

        {fit ? (
          <FitBanner fit={fit} coverage={card!.classification.coverage} flagged={flagged} onPress={() => showTab('forMe')} />
        ) : null}

        <RegistryNotice card={card!} />

        <FactsTable card={card!} onShowAll={() => showTab('composition')} />

        <HalalLine card={card!} />

        {card!.facts?.onKzShelf ? (
          <View style={styles.pills}>
            <Pill label={t('pillKzShelf')} icon="storefront-outline" tint="blue" />
          </View>
        ) : null}

        <View onLayout={(event) => setTabsY(event.nativeEvent.layout.y)}>
          <TabBar<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'forMe', label: t('tabForMe') },
              { value: 'health', label: t('tabHealth') },
              { value: 'composition', label: t('tabComposition') },
            ]}
          />
        </View>

        {/* key — чтобы вкладка монтировалась заново и её карточки появлялись лесенкой (Stagger). */}
        <View key={tab}>
          {tab === 'forMe' && fit ? (
            <ForMeTab card={card!} fit={fit} onSelect={setDetail} onShowAll={() => setTab('composition')} />
          ) : null}
          {tab === 'health' ? <HealthTab card={card!} /> : null}
          {tab === 'composition' ? <CompositionView analysis={card!} onSelect={setDetail} showScore={false} /> : null}
        </View>

        <AboutProduct card={card!} sourceLabel={sourceLabel} />

        {card!.facts ? <WhereToBuy barcode={card!.barcode} /> : null}

        <Alternatives card={card!} />

        <ChecksLine count={checksCount} />

        <CareLink card={card!} />

        {isLocalCard(card!) && card!.barcode ? (
          <Button title={t('scanIngredients')} variant="secondary" onPress={() => photographIngredients(card!.barcode!)} />
        ) : null}

        <ThemedText variant="caption" tone="muted" style={styles.center}>
          {sourceLabel}
        </ThemedText>
      </ScrollView>

      <DetailSheet item={detail} onClose={() => setDetail(null)} />
    </Screen>
  );
}

/** Экран карточки: шапка «Информация о продукте» стоит на месте, прокручивается только содержимое. */
function Screen({ right, children }: { right?: ReactNode; children: ReactNode }) {
  const t = useT();
  const palette = usePalette();
  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScreenHeader title={t('productInfo')} right={right} />
      {children}
    </View>
  );
}

/**
 * На iOS карточку из списков открывает зум-переход Link.AppleZoom (строка → фото). Тогда свой вход
 * не нужен — он спорил бы с системной анимацией. После скана зума нет: туда ведёт не строка, а камера.
 */
const ZOOM_FROM_LIST = Platform.OS === 'ios';

/**
 * Сердечко «в избранное». Добавили — контур «наливается» заливкой пружиной `springs.snappy` (без перелёта:
 * перелёт в карточке один — у «печати вердикта») и одна лёгкая вибрация вместе с картинкой. Убрали —
 * заливка уходит так же, без вибрации. Цвет — розовый оттенок разделов, не красный: красный в AINA
 * значит «опасно». С «Уменьшением движения» — короткий кроссфейд без масштаба.
 */
function FavoriteButton({ saved, label, onToggle }: { saved: boolean; label: string; onToggle: () => void }) {
  const palette = usePalette();
  const tints = useTints();
  const reduced = useReducedMotion();
  const fill = useSharedValue(saved ? 1 : 0);

  useEffect(() => {
    fill.set(
      reduced
        ? withTiming(saved ? 1 : 0, { duration: motion.fast })
        : withSpring(saved ? 1 : 0, { ...springs.snappy, reduceMotion: ReduceMotion.Never }),
    );
  }, [saved, reduced, fill]);

  const outline = useAnimatedStyle(() => ({ opacity: 1 - fill.get() }));
  const solid = useAnimatedStyle(() => ({
    opacity: fill.get(),
    transform: [{ scale: reduced ? 1 : 0.6 + 0.4 * fill.get() }],
  }));

  const press = () => {
    if (!saved) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onToggle();
  };

  return (
    <PressableScale
      onPress={press}
      hitSlop={spacing.xs}
      scaleTo={0.9}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: saved }}
      style={[styles.glass, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
    >
      <View style={styles.heart}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.heartLayer, outline]}>
          <Icon name="heart" size={20} color={palette.text} filled={false} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.heartLayer, solid]}>
          <Icon name="heart" size={20} color={tints.pink.ink} filled />
        </Animated.View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heart: { width: 20, height: 20 },
  heartLayer: { alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  plainContent: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  center: { textAlign: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  notFound: { gap: spacing.md, paddingVertical: spacing.lg },
  // Иллюстрация по левому краю, как текст под ней: блок читается сверху вниз одной колонкой.
  notFoundArt: { alignItems: 'flex-start', marginLeft: -spacing.md },
  glass: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
