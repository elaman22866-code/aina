import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { FitBanner } from '@/components/fit-banner';
import { Pill } from '@/components/pill';
import { ProductSkeleton } from '@/components/skeleton';
import { TabBar } from '@/components/tabs';
import { ThemedText } from '@/components/themed-text';
import { Button, CenteredState } from '@/components/ui';
import { SERVER_ENABLED } from '@/constants';
import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { NetworkError } from '@/lib/api';
import { saveScan } from '@/lib/db';
import { hasFavorite, toggleFavorite } from '@/lib/favorites';
import { fitFor } from '@/lib/fit';
import { cachedProduct, isLocalCard, lookupBarcode, refreshProduct } from '@/lib/products';
import { syncHistory } from '@/lib/sync';
import type { Analysis, Ingredient, ProductCard } from '@/lib/types';
import { motion, radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { CompositionView } from './composition';
import { DetailSheet } from './detail-sheet';
import { ForMeTab } from './for-me';
import { HealthTab } from './health';
import { RegistryNotice } from './registry-notice';

type State =
  | { kind: 'loading' }
  | { kind: 'card'; card: ProductCard; offline: boolean }
  | { kind: 'not-found'; barcode: string; pending: boolean; preview: Analysis | null }
  | { kind: 'error'; barcode: string | null };

type Tab = 'forMe' | 'health' | 'composition';

const TITLE_LINES = 4;

/**
 * Карточка продукта по штрихкоду (после скана) или по id (из истории и поиска).
 * Карточка из кэша телефона показывается мгновенно, затем обновляется из сети.
 */
export function ProductScreen({ barcode, id, scannedAt }: { barcode?: string; id?: string; scannedAt?: number }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const { userId } = useAuth();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [tab, setTab] = useState<Tab>('forMe');
  const [detail, setDetail] = useState<Ingredient | null>(null);
  const [saved, setSaved] = useState(false);
  const [titleOpen, setTitleOpen] = useState(false);
  const recorded = useRef(false);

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
        .then(syncHistory)
        .catch(() => {});
    },
    [barcode, scannedAt],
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
  }, [card?.barcode]);

  // Вердикт пересчитывается только когда меняется товар или профиль, а не на каждый рендер.
  const fit = useMemo(() => (card ? fitFor(profile, card) : null), [card, profile]);

  // У полки человек часто не смотрит на экран: «не подходит» должно чувствоваться рукой.
  // Только сразу после скана и только один раз — открытие из истории не вибрирует.
  const buzzed = useRef(false);
  useEffect(() => {
    if (!scannedAt || !fit || buzzed.current || fit.verdict === 'unknown') return;
    // Без профиля личного вердикта нет — вибрируем только на красный состав.
    if (!fit.personalized && fit.composition !== 'red') return;
    buzzed.current = true;
    const type = {
      avoid: Haptics.NotificationFeedbackType.Error,
      caution: Haptics.NotificationFeedbackType.Warning,
      ok: Haptics.NotificationFeedbackType.Success,
    }[fit.verdict];
    Haptics.notificationAsync(type).catch(() => {});
  }, [fit, scannedAt]);

  const photographIngredients = (code: string) =>
    router.replace({ pathname: '/', params: { mode: 'ingredients', barcode: code } });

  if (state.kind === 'loading') return <ProductSkeleton />;

  if (state.kind === 'error') {
    return (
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
    );
  }

  if (state.kind === 'not-found') {
    return (
      <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
        <View style={styles.notFound}>
          <ThemedText variant="title2">{state.pending ? t('pendingTitle') : t('notFoundTitle')}</ThemedText>
          <ThemedText tone="muted">
            {state.pending ? t('pendingText') : SERVER_ENABLED ? t('notFoundText') : t('notFoundTextLocal')}
          </ThemedText>
          <Button title={t('scanIngredients')} onPress={() => photographIngredients(state.barcode)} />
        </View>
        {state.preview ? <CompositionView analysis={state.preview} /> : null}
      </ScrollView>
    );
  }

  const { offline } = state;
  const sourceLabel = card!.facts
    ? t('sourceCatalog')
    : ({ off: t('sourceOff'), local: t('sourceLocal') }[card!.source as string] ?? t('sourceCommunity'));

  return (
    <>
      <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
        {offline ? (
          <ThemedText variant="footnote" tone="muted" style={styles.center}>
            {t('offlineCached')}
          </ThemedText>
        ) : null}

        <View style={styles.header}>
          <ProductThumb key={card!.images.front ?? 'none'} uri={card!.images.front} />
          <View style={styles.headerText}>
            {/* Названия из реестра бывают на десяток строк и уводят вердикт за экран:
                сворачиваем до четырёх, нажатие показывает целиком. */}
            <ThemedText
              variant="title2"
              numberOfLines={titleOpen ? undefined : TITLE_LINES}
              onPress={() => setTitleOpen((open) => !open)}
            >
              {card!.name ?? card!.barcode ?? t('appName')}
            </ThemedText>
            <ThemedText variant="subhead" tone="muted">
              {[card!.brand, card!.quantity, card!.barcode].filter(Boolean).join(' · ')}
            </ThemedText>
          </View>
          {card!.barcode ? (
            <FavoriteButton
              saved={saved}
              label={t(saved ? 'favoriteRemove' : 'favoriteAdd')}
              onToggle={() => toggleFavorite(card!, userId).then(setSaved)}
            />
          ) : null}
        </View>

        {card!.facts?.isHalal || card!.facts?.onKzShelf ? (
          <View style={styles.pills}>
            {card!.facts.isHalal ? <Pill label={t('pillHalal')} icon="checkmark-circle" tint="teal" /> : null}
            {card!.facts.onKzShelf ? <Pill label={t('pillKzShelf')} icon="storefront-outline" tint="blue" /> : null}
          </View>
        ) : null}

        {fit ? <FitBanner fit={fit} coverage={card!.classification.coverage} /> : null}

        <RegistryNotice card={card!} />

        <TabBar<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'forMe', label: t('tabForMe') },
            { value: 'health', label: t('tabHealth') },
            { value: 'composition', label: t('tabComposition') },
          ]}
        />

        {/* key — чтобы вкладка монтировалась заново и её карточки появлялись лесенкой (Stagger). */}
        <View key={tab}>
          {tab === 'forMe' && fit ? (
            <ForMeTab card={card!} fit={fit} onSelect={setDetail} onShowAll={() => setTab('composition')} />
          ) : null}
          {tab === 'health' ? <HealthTab card={card!} /> : null}
          {tab === 'composition' ? <CompositionView analysis={card!} onSelect={setDetail} showScore={false} /> : null}
        </View>

        {isLocalCard(card!) && card!.barcode ? (
          <Button title={t('scanIngredients')} variant="secondary" onPress={() => photographIngredients(card!.barcode!)} />
        ) : null}

        <ThemedText variant="caption" tone="muted" style={styles.center}>
          {sourceLabel}
        </ThemedText>
      </ScrollView>

      <DetailSheet item={detail} onClose={() => setDetail(null)} />
    </>
  );
}

/**
 * Сердечко «в избранное». Добавили — сердце подпрыгивает (до 125 % и пружиной обратно) и щёлкает
 * вибрацией: это подтверждение, что товар сохранён. Убрали — без праздника, просто контур.
 * С «Уменьшением движения» прыжка нет, остаётся смена значка и цвета.
 */
function FavoriteButton({ saved, label, onToggle }: { saved: boolean; label: string; onToggle: () => void }) {
  const palette = usePalette();
  const scale = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  const press = () => {
    if (!saved) {
      scale.set(
        withSequence(
          withTiming(1.25, { duration: motion.fast, easing: motion.easing }),
          withSpring(1, { duration: 320, dampingRatio: 0.5 }),
        ),
      );
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onToggle();
  };

  return (
    <Pressable
      onPress={press}
      hitSlop={spacing.xs}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: saved }}
      style={styles.heart}
    >
      <Animated.View style={popStyle}>
        <Ionicons name={saved ? 'heart' : 'heart-outline'} size={28} color={saved ? palette.danger : palette.muted} />
      </Animated.View>
    </Pressable>
  );
}

/**
 * Фото товара в плитке. Плитка есть всегда: без фото или если картинка не загрузилась
 * (магазины меняют ссылки) — значок вместо пустого места, и заголовок не «съезжает».
 */
function ProductThumb({ uri }: { uri?: string | null }) {
  const palette = usePalette();
  const [failed, setFailed] = useState(false);
  return (
    <View style={[styles.thumb, { backgroundColor: palette.surfaceAlt }]} importantForAccessibility="no-hide-descendants">
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={styles.thumbImage}
          contentFit="contain"
          transition={150}
          onError={() => setFailed(true)}
        />
      ) : (
        <Ionicons name="basket-outline" size={30} color={palette.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  center: { textAlign: 'center' },
  header: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  thumb: {
    width: 72,
    height: 96,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Размер явно, а не absoluteFill: в браузере expo-image с absoluteFill застревает на «проявлении».
  thumbImage: { width: '100%', height: '100%' },
  headerText: { flex: 1, gap: spacing.xs },
  heart: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  notFound: { gap: spacing.md, paddingVertical: spacing.lg },
});
