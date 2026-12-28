import * as Haptics from 'expo-haptics';
import { Link, router } from 'expo-router';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  interpolate,
  Keyframe,
  ReduceMotion,
  type SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { Illustration } from '@/components/illustration';
import { FitBanner } from '@/components/fit-banner';
import { SEAL_IMPACT_MS } from '@/components/score-ring';
import { ForWhom } from '@/components/for-whom';
import { HeroGradient } from '@/components/gradient';
import { MacroTiles } from '@/components/macro-tiles';
import { Pill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { ProductThumb } from '@/components/product-thumb';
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
import { motion, radius, shadows, spacing, springs, TOUCH_TARGET, usePalette, useTints } from '@/theme';

import { AboutProduct } from './about';
import { Alternatives } from './alternatives';
import { CareLink } from './care-link';
import { CompositionView } from './composition';
import { DetailSheet } from './detail-sheet';
import { ForMeTab } from './for-me';
import { HealthTab } from './health';
import { RegistryNotice } from './registry-notice';
import { WhereToBuy } from './where-to-buy';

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
  const { profile, checks } = useProfile();
  const { userId } = useAuth();
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [tab, setTab] = useState<Tab>('forMe');
  const [detail, setDetail] = useState<Ingredient | null>(null);
  const [saved, setSaved] = useState(false);
  const [titleOpen, setTitleOpen] = useState(false);
  const recorded = useRef(false);

  // Прокрутка карточки: по ней над кнопками проявляется плотная панель с названием (TopBar).
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.set(event.contentOffset.y);
  });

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
    router.replace({ pathname: '/', params: { mode: 'ingredients', barcode: code } });

  if (state.kind === 'loading') {
    return (
      <Screen>
        <TopBar />
        <ProductSkeleton />
      </Screen>
    );
  }

  if (state.kind === 'error') {
    return (
      <Screen>
        <TopBar />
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
        <TopBar />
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

  return (
    <Screen>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={styles.scroll}>
        <ProductStage key={card!.images.front ?? 'none'} uri={card!.images.front} enter={!ZOOM_FROM_LIST || !!scannedAt} />

        {/* Лист с содержимым наплывает на сцену скруглёнными углами — как в образце блюда. */}
        <View style={[styles.sheet, { backgroundColor: palette.background }]}>
          {offline ? (
            <ThemedText variant="footnote" tone="muted" style={styles.center}>
              {t('offlineCached')}
            </ThemedText>
          ) : null}

          <View style={styles.titleBlock}>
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

          {/* Ответ — сразу под названием: ради него товар и сканировали. Магазины, полка и КБЖУ — ниже;
              «Где купить» уехал в конец карточки, к «О продукте». */}
          <ForWhom />

          {fit ? <FitBanner fit={fit} coverage={card!.classification.coverage} /> : null}

          <RegistryNotice card={card!} />

          {/* Халал больше не плашкой «Халал»: статус с источником — в блоке «О продукте» (lib/halal.ts). */}
          {card!.facts?.onKzShelf ? (
            <View style={styles.pills}>
              <Pill label={t('pillKzShelf')} icon="storefront-outline" tint="blue" />
            </View>
          ) : null}

          <MacroTiles nutriments={card!.facts?.nutriments} />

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

          <AboutProduct card={card!} sourceLabel={sourceLabel} />

          {card!.facts ? <WhereToBuy barcode={card!.barcode} /> : null}

          <Alternatives card={card!} />

          <CareLink card={card!} />

          {isLocalCard(card!) && card!.barcode ? (
            <Button title={t('scanIngredients')} variant="secondary" onPress={() => photographIngredients(card!.barcode!)} />
          ) : null}

          <ThemedText variant="caption" tone="muted" style={styles.center}>
            {sourceLabel}
          </ThemedText>
        </View>
      </Animated.ScrollView>

      {/* Кнопки «назад» и «в избранное» висят над сценой и остаются на месте при прокрутке. */}
      <TopBar floating scrollY={scrollY} title={card!.name}>
        {card!.barcode ? (
          <FavoriteButton
            saved={saved}
            label={t(saved ? 'favoriteRemove' : 'favoriteAdd')}
            onToggle={() => toggleFavorite(card!, userId).then(setSaved)}
          />
        ) : null}
      </TopBar>

      <DetailSheet item={detail} onClose={() => setDetail(null)} />
    </Screen>
  );
}

function Screen({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return <View style={[styles.screen, { backgroundColor: palette.background }]}>{children}</View>;
}

/**
 * Верхняя строка карточки: «назад» слева, действия справа — круглые «стеклянные» кнопки, как в образце.
 * Системной шапки у карточки нет (её заменяет сцена с фото), поэтому «назад» рисуем сами; если идти
 * некуда (открыли по ссылке), возвращаемся на «Главную». `floating` — поверх сцены, иначе — над содержимым.
 *
 * Над сценой панель прозрачная. Прокрутили — под кнопками проявляется плотный фон (иначе «стекло» на белых
 * карточках не видно и стрелка налезает на текст), а когда название уходит под панель — оно появляется
 * в ней. Прозрачность привязана к прокрутке, а не ко времени, поэтому «Уменьшение движения» её не касается.
 */
function TopBar({
  floating,
  scrollY,
  title,
  children,
}: {
  floating?: boolean;
  scrollY?: SharedValue<number>;
  title?: string | null;
  children?: ReactNode;
}) {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/search'));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: scrollY ? interpolate(scrollY.get(), [SOLID_AT - spacing.xxl, SOLID_AT], [0, 1], Extrapolation.CLAMP) : 0,
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: scrollY ? interpolate(scrollY.get(), [TITLE_AT, TITLE_AT + spacing.xl], [0, 1], Extrapolation.CLAMP) : 0,
  }));
  return (
    <View
      style={[styles.topBar, floating && styles.topBarFloating, { paddingTop: insets.top + spacing.sm }]}
      pointerEvents="box-none"
    >
      {scrollY ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.backdrop, { backgroundColor: palette.background, borderBottomColor: palette.border }, backdropStyle]}
        />
      ) : null}
      <GlassButton label={t('back')} onPress={back}>
        <Icon name="chevron-back" size={24} color={palette.text} />
      </GlassButton>
      {/* Название в панели — подсказка глазам; диктор читает его в самой карточке. */}
      {title ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.barTitle, titleStyle]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <ThemedText variant="headline" numberOfLines={1} style={styles.center}>
            {title}
          </ThemedText>
        </Animated.View>
      ) : null}
      {/* Правое место занято всегда, даже без сердечка, — чтобы название стояло по центру. */}
      <View style={styles.barSlot}>{children}</View>
    </View>
  );
}

function GlassButton({
  label,
  onPress,
  selected,
  children,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  children: ReactNode;
}) {
  const palette = usePalette();
  return (
    <PressableScale
      onPress={onPress}
      hitSlop={spacing.xs}
      scaleTo={0.92}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={selected === undefined ? undefined : { selected }}
      style={[styles.glass, shadows.card, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
    >
      {children}
    </PressableScale>
  );
}

/**
 * На iOS карточку из списков открывает зум-переход Link.AppleZoom (строка → блюдо). Тогда свой вход
 * не нужен — он спорил бы с системной анимацией. После скана зума нет: туда ведёт не строка, а камера.
 */
const ZOOM_FROM_LIST = Platform.OS === 'ios';

/**
 * «Почти общий элемент»: фото прилетает из 92 % и проявляется, а пастельная сцена под ним — на 60 мс позже.
 * Так карточка читается продолжением строки или скана, а не новым экраном. Кривая — motion.easing,
 * без перелёта: перелёт в карточке один — у «печати вердикта».
 */
const PLATE_ENTER = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.92 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: motion.easing },
}).duration(motion.enter);
const STAGE_ENTER = FadeIn.duration(motion.enter).delay(60);

/**
 * Сцена с фото товара: пастельный градиент «мята → персик», фото на белом «блюде» с мягкой тенью —
 * как тарелка с салатом в образце. Фото магазинов почти всегда на белом фоне, поэтому белое блюдо
 * делает их частью сцены, а не вырезанной картинкой. Без фото — корзина на том же блюде.
 *
 * Блюдо — цель зум-перехода iOS 18+ (`Link.AppleZoomTarget`): из строки списка миниатюра «вырастает»
 * в него системной анимацией. Где зума нет (Android, браузер, переход из сканера) — `enter` включает
 * свой «почти общий» вход. С «Уменьшением движения» Reanimated заменяет вход мгновенным появлением.
 */
function ProductStage({ uri, enter }: { uri?: string | null; enter: boolean }) {
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  const photo = !!uri && !failed;
  return (
    <View style={[styles.stage, { paddingTop: insets.top + STAGE_TOP }]}>
      <Animated.View entering={enter ? STAGE_ENTER : undefined} style={StyleSheet.absoluteFill}>
        <HeroGradient />
      </Animated.View>
      <Link.AppleZoomTarget>
        <Animated.View
          entering={enter ? PLATE_ENTER : undefined}
          style={[styles.plate, shadows.float, { backgroundColor: photo ? palette.photoBackdrop : palette.surface }]}
        >
          <ProductThumb uri={uri} size={PLATE - spacing.xl} style={styles.plateThumb} onError={() => setFailed(true)} />
        </Animated.View>
      </Link.AppleZoomTarget>
    </View>
  );
}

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
    <GlassButton label={label} onPress={press} selected={saved}>
      <View style={styles.heart}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.heartLayer, outline]}>
          <Icon name="heart" size={24} color={palette.text} filled={false} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, styles.heartLayer, solid]}>
          <Icon name="heart" size={24} color={tints.pink.ink} filled />
        </Animated.View>
      </View>
    </GlassButton>
  );
}

/** Блюдо с фото — около пятой части экрана: вердикт под названием должен быть виден без прокрутки. */
const PLATE = 156;
/** Сцена: сверху место под кнопки, снизу — под наплыв листа. Без системной полосы, она у всех своя. */
const STAGE_TOP = TOUCH_TARGET + spacing.md;
const STAGE_BOTTOM = spacing.xxl + spacing.md;
/** Строка кнопок: отступ, кнопка, отступ */
const BAR = spacing.sm + TOUCH_TARGET + spacing.sm;
const SHEET_TOP = STAGE_TOP + PLATE + STAGE_BOTTOM - radius.xl;
/** Прокрутка, при которой край листа доходит до панели (фон плотный) и название уходит под неё */
const SOLID_AT = SHEET_TOP - BAR;
const TITLE_AT = SHEET_TOP + spacing.xl - BAR;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  heart: { width: 24, height: 24 },
  heartLayer: { alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingBottom: spacing.xxl * 2 },
  plainContent: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  center: { textAlign: 'center' },
  stage: { alignItems: 'center', paddingBottom: STAGE_BOTTOM, overflow: 'hidden' },
  plate: {
    width: PLATE,
    height: PLATE,
    borderRadius: radius.xl + spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Плитку фото заменяет само «блюдо»: своя подложка и рамка плитки здесь не нужны.
  plateThumb: { backgroundColor: 'transparent', borderWidth: 0 },
  sheet: {
    marginTop: -radius.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  titleBlock: { gap: spacing.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  notFound: { gap: spacing.md, paddingVertical: spacing.lg },
  // Иллюстрация по левому краю, как текст под ней: блок читается сверху вниз одной колонкой.
  notFoundArt: { alignItems: 'flex-start', marginLeft: -spacing.md },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  topBarFloating: { position: 'absolute', top: 0, left: 0, right: 0 },
  backdrop: { ...StyleSheet.absoluteFill, borderBottomWidth: StyleSheet.hairlineWidth },
  barTitle: { flex: 1, marginHorizontal: spacing.sm },
  barSlot: { width: TOUCH_TARGET, height: TOUCH_TARGET },
  glass: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
