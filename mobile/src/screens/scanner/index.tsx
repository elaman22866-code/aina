import { type BarcodeScanningResult, type BarcodeType, CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, type LayoutRectangle, StyleSheet, View } from 'react-native';
import Animated, {
  css,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { Icon, type IconName } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { Button, CenteredState, Segmented } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { recognizeIngredients } from '@/lib/ocr';
import { motion, radius, spacing, springs, usePalette } from '@/theme';

/**
 * Зелёный «Состава», осветлённый для камеры: заметен на любом кадре — от тёмной полки до белой коробки.
 * Это прицел, а не оценка: вердикт товара появится словами на карточке.
 */
const SCAN_INK = '#9BE27A';
/** «Нашёл»: изумрудный AINA, осветлённый для тёмного кадра (как акцент тёмной темы). */
const FOUND_INK = '#4CC79A';
/**
 * Сколько показываем «нашёл» перед переходом в карточку: рамка успевает стянуться к коду, и переход
 * читается как продолжение одного движения, а не как скачок. Меньше — не видно, больше — ожидание.
 */
const FOUND_MS = 280;
/** «Ошибка»: оранжевый «внимание» тёмной темы — не красный: это не опасность, а «попробуйте ещё». */
const ERROR_INK = '#FFA14A';
/** Через сколько без кода предлагаем сфотографировать состав: дольше человек уже сам сдаётся. */
const NO_CODE_HELP_MS = 10000;

/** Линия ходит сверху вниз и обратно внутри рамки: «камера ищет код». Абсолютная и без детей — двигаем `top`. */
const SWEEP = css.keyframes({
  from: { top: '6%' },
  to: { top: '92%' },
});

/** С «Уменьшением движения» линия стоит посередине и только мерцает. */
const GLOW = css.keyframes({
  from: { opacity: 0.35 },
  to: { opacity: 1 },
});

const scan = css.create({
  sweep: {
    animationName: SWEEP,
    animationDuration: 1700,
    animationIterationCount: 'infinite',
    animationDirection: 'alternate',
    animationTimingFunction: 'ease-in-out',
  },
  glow: {
    animationName: GLOW,
    animationDuration: 1100,
    animationIterationCount: 'infinite',
    animationDirection: 'alternate',
    animationTimingFunction: 'ease-in-out',
  },
  paused: { animationPlayState: 'paused' },
});

export type ScanMode = 'barcode' | 'ingredients';

// expo-camera входит в Expo Go, поэтому приложение запускается без сборки нативного проекта.
// UPC-A приходит отдельным типом, к EAN-13 его приводит normalizeBarcode.
const BARCODE_TYPES: BarcodeType[] = ['ean13', 'ean8', 'upc_a', 'upc_e'];
// Один и тот же код в кадре приходит десятки раз в секунду — открываем карточку один раз.
const SAME_CODE_COOLDOWN_MS = 4000;

type ComposeArgs = { text: string; engine: string; confidence: string; imageUri: string; limited: string; elapsedMs: string };
const EMPTY_COMPOSE: ComposeArgs = { text: '', engine: 'manual', confidence: '', imageUri: '', limited: '', elapsedMs: '' };

export function ScannerScreen({ initialMode, barcode }: { initialMode?: ScanMode; barcode?: string }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const [permission, requestPermission] = useCameraPermissions();
  const isFocused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  // Режим приходит из маршрута («сфотографировать состав» для ненайденного штрихкода),
  // пользователь может переключить его вручную — тогда выигрывает его выбор.
  const [chosenMode, setChosenMode] = useState<ScanMode | null>(null);
  const mode = chosenMode ?? initialMode ?? 'barcode';
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<CameraView>(null);
  const lastCode = useRef<{ value: string; at: number } | null>(null);
  // «Нашёл» живёт до ухода с экрана: вернулись к камере — рамка снова ищет.
  const [found, setFound] = useState(false);
  // Код долго не находится (нет штрихкода, плохой свет) — показываем кнопку «Сфотографировать состав».
  const [stuck, setStuck] = useState(false);
  const searching = mode === 'barcode' && isFocused && appActive && !found;
  useEffect(() => {
    if (!searching) return;
    const timer = setTimeout(() => setStuck(true), NO_CODE_HELP_MS);
    return () => {
      clearTimeout(timer);
      setStuck(false);
    };
  }, [searching]);
  const [frameRect, setFrameRect] = useState<LayoutRectangle | null>(null);
  const [wrapRect, setWrapRect] = useState<LayoutRectangle | null>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useFocusEffect(
    useCallback(
      () => () => {
        // Ушли с экрана раньше, чем открылась карточка (переключили вкладку) — не открываем её следом.
        if (openTimer.current) clearTimeout(openTimer.current);
        setFound(false);
      },
      [],
    ),
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  // Поверх камеры статус-бар светлый; на экране разрешения (светлый фон) — обычный.
  const cameraShown = !!permission?.granted;
  useFocusEffect(
    useCallback(() => {
      if (!cameraShown) return;
      setStatusBarStyle('light', true);
      return () => setStatusBarStyle('auto', true);
    }, [cameraShown]),
  );

  function onBarcodeScanned({ data }: BarcodeScanningResult) {
    if (mode !== 'barcode' || !data) return;
    const now = Date.now();
    if (lastCode.current?.value === data && now - lastCode.current.at < SAME_CODE_COOLDOWN_MS) return;
    lastCode.current = { value: data, at: now };
    // Одна короткая вибрация — вместе с тем, как рамка стягивается к коду; карточка откроется следом.
    Haptics.selectionAsync().catch(() => {});
    setFound(true);
    openTimer.current = setTimeout(
      () => router.push({ pathname: '/barcode/[code]', params: { code: data, t0: String(now) } }),
      FOUND_MS,
    );
  }

  function openCompose(args: ComposeArgs) {
    router.push({ pathname: '/compose', params: { ...args, barcode: barcode ?? '' } });
  }

  async function captureIngredients() {
    if (busy || !camera.current) return;
    setBusy(true);
    setError(null);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.9 });
      if (!photo?.uri) throw new Error('no photo');
      const result = await recognizeIngredients(photo.uri, profile.lang);
      // Пустой текст допустим, только если распознавать было нечем: состав можно ввести вручную.
      if (!result.text.trim() && !result.limited) {
        setError(t('ocrFailed'));
        return;
      }
      openCompose({
        text: result.text,
        engine: result.engine,
        confidence: result.confidence != null ? String(result.confidence) : '',
        imageUri: result.imageUri,
        limited: result.limited ? '1' : '',
        elapsedMs: String(result.elapsedMs),
      });
    } catch {
      setError(t('ocrFailed'));
    } finally {
      setBusy(false);
    }
  }

  if (!permission) return <CenteredState title={t('loading')} />;

  if (!permission.granted) {
    return (
      <CenteredState illustration="camera" title={t('cameraPermissionTitle')} text={t('cameraPermissionText')}>
        {permission.canAskAgain ? <Button title={t('cameraPermissionButton')} onPress={requestPermission} /> : null}
        <Button title={t('enterManually')} variant="secondary" onPress={() => openCompose(EMPTY_COMPOSE)} />
      </CenteredState>
    );
  }

  return (
    <View style={styles.container}>
      {isFocused && appActive ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          autofocus="on"
          onCameraReady={() => setReady(true)}
          barcodeScannerSettings={{ barcodeTypes: BARCODE_TYPES }}
          onBarcodeScanned={mode === 'barcode' ? onBarcodeScanned : undefined}
        />
      ) : null}

      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <Segmented
          value={mode}
          onChange={(value) => {
            setError(null);
            setChosenMode(value);
          }}
          options={[
            { value: 'barcode', label: t('modeBarcode') },
            { value: 'ingredients', label: t('modeIngredients') },
          ]}
        />
      </View>

      <View pointerEvents="none" style={styles.frameWrap} onLayout={(event) => setWrapRect(event.nativeEvent.layout)}>
        {frameRect && wrapRect ? <ScanDim frame={frameRect} width={wrapRect.width} height={wrapRect.height} /> : null}
        <ScanFrame
          mode={mode}
          active={isFocused && appActive}
          state={found ? 'found' : error ? 'error' : 'searching'}
          onLayout={setFrameRect}
        />
        <View style={styles.hintPill}>
          <ThemedText variant="callout" color="#FFFFFF" style={styles.hint}>
            {error ?? (mode === 'barcode' ? t('hintBarcode') : t('hintIngredients'))}
          </ThemedText>
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        {mode === 'ingredients' ? (
          busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color="#FFFFFF" />
              <ThemedText variant="callout" color="#FFFFFF" style={styles.hint}>
                {t('recognizing')}
              </ThemedText>
            </View>
          ) : (
            <PressableScale
              onPress={captureIngredients}
              disabled={!ready}
              accessibilityRole="button"
              accessibilityLabel={t('shutter')}
              scaleTo={0.92}
              style={styles.shutter}
            >
              <View style={styles.shutterInner} />
            </PressableScale>
          )
        ) : null}
        {stuck ? (
          <GlassButton
            icon="camera-outline"
            label={t('scanIngredients')}
            onPress={() => {
              setError(null);
              setChosenMode('ingredients');
            }}
          />
        ) : null}
        <GlassButton icon="create-outline" label={t('enterManually')} quiet onPress={() => openCompose(EMPTY_COMPOSE)} />
      </View>
    </View>
  );
}

/**
 * «Стеклянная» кнопка поверх камеры — тот же материал, что круглые кнопки над фото товара (TopBar):
 * светлое матовое стекло с тёмным текстом читается на любом кадре, от тёмной полки до белой коробки.
 * `quiet` — второстепенное действие: ниже и с меньшим значком.
 */
function GlassButton({ icon, label, onPress, quiet }: { icon: IconName; label: string; onPress: () => void; quiet?: boolean }) {
  const palette = usePalette();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.95}
      style={[styles.glass, quiet && styles.glassQuiet, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
    >
      <Icon name={icon} size={quiet ? 18 : 20} color={palette.text} />
      <ThemedText variant={quiet ? 'subhead' : 'headline'} style={styles.glassLabel}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

/**
 * Мягкое затемнение вокруг рамки: кадр за прицелом приглушён, внутри — как есть. Вырез того же скругления,
 * что уголки, поэтому рамка читается окном, а не наклейкой поверх видео.
 */
function ScanDim({ frame, width, height }: { frame: LayoutRectangle; width: number; height: number }) {
  const r = radius.md;
  const { x, y, width: w, height: h } = frame;
  const hole =
    `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
    `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <Path d={`M0 0H${width}V${height}H0Z${hole}`} fill="#000000" fillOpacity={0.38} fillRule="evenodd" />
    </Svg>
  );
}

/**
 * Рамка прицела: четыре ярких уголка вместо сплошной белой рамки — кадр не «заперт», а размечен.
 * В режиме штрихкода внутри ходит светящаяся линия: камера ищет код. Линия стоит на паузе,
 * пока экран не виден, а с «Уменьшением движения» не ходит, а мерцает посередине.
 */
type FrameState = 'searching' | 'found' | 'error';

function ScanFrame({
  mode,
  active,
  state,
  onLayout,
}: {
  mode: ScanMode;
  active: boolean;
  state: FrameState;
  onLayout: (rect: LayoutRectangle) => void;
}) {
  const reduced = useReducedMotion();
  const found = state === 'found';
  // «Ошибка»: рамка один раз покачивается («нет») и становится оранжевой. Короткая серия сдвигов,
  // а не пружина с перелётом. С «Уменьшением движения» — только смена цвета.
  const shake = useSharedValue(0);
  const warn = useSharedValue(0);
  useEffect(() => {
    warn.set(withTiming(state === 'error' ? 1 : 0, { duration: motion.fast }));
    if (state !== 'error' || reduced) return;
    const step = { duration: 55 };
    shake.set(withSequence(withTiming(-7, step), withTiming(7, step), withTiming(-4, step), withTiming(4, step), withTiming(0, step)));
  }, [state, reduced, shake, warn]);
  // Рамка «нашла»: уголки стягиваются к коду пружиной springs.calm (без перелёта) и становятся
  // изумрудными, линия поиска гаснет. Цвет меняется плавно, но без пружины — это не движение.
  const pull = useSharedValue(0);
  const tint = useSharedValue(0);
  useEffect(() => {
    pull.set(reduced ? 0 : withSpring(found ? 1 : 0, springs.calm));
    tint.set(withTiming(found ? 1 : 0, { duration: motion.fast }));
  }, [found, reduced, pull, tint]);
  const frame = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }, { scale: 1 - 0.16 * pull.get() }] }));
  const ink = useAnimatedStyle(() => ({
    borderColor:
      warn.get() > 0
        ? interpolateColor(warn.get(), [0, 1], [SCAN_INK, ERROR_INK])
        : interpolateColor(tint.get(), [0, 1], [SCAN_INK, FOUND_INK]),
  }));
  const line = useAnimatedStyle(() => ({ opacity: 1 - tint.get() }));
  return (
    <Animated.View
      style={[mode === 'barcode' ? styles.frameBarcode : styles.frameText, frame]}
      onLayout={(event) => onLayout(event.nativeEvent.layout)}
    >
      <Animated.View style={[styles.corner, styles.cornerTL, ink]} />
      <Animated.View style={[styles.corner, styles.cornerTR, ink]} />
      <Animated.View style={[styles.corner, styles.cornerBL, ink]} />
      <Animated.View style={[styles.corner, styles.cornerBR, ink]} />
      {mode === 'barcode' ? (
        <Animated.View style={[StyleSheet.absoluteFill, line]}>
          <Animated.View style={[styles.line, reduced ? [styles.lineMiddle, scan.glow] : scan.sweep, !active && scan.paused]} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

const CORNER = 30;
const CORNER_WIDTH = 4;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  top: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  frameWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: spacing.lg },
  frameBarcode: { width: '78%', aspectRatio: 2.2 },
  frameText: { width: '86%', aspectRatio: 0.8 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: SCAN_INK },
  cornerTL: { top: 0, left: 0, borderTopWidth: CORNER_WIDTH, borderLeftWidth: CORNER_WIDTH, borderTopLeftRadius: radius.md },
  cornerTR: { top: 0, right: 0, borderTopWidth: CORNER_WIDTH, borderRightWidth: CORNER_WIDTH, borderTopRightRadius: radius.md },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: CORNER_WIDTH, borderLeftWidth: CORNER_WIDTH, borderBottomLeftRadius: radius.md },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: CORNER_WIDTH,
    borderRightWidth: CORNER_WIDTH,
    borderBottomRightRadius: radius.md,
  },
  line: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    top: '6%',
    height: 2,
    borderRadius: 1,
    backgroundColor: SCAN_INK,
    // Свечение линии — тень того же цвета (iOS); на Android тень у такой линии не рисуется, линия просто яркая.
    shadowColor: SCAN_INK,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  lineMiddle: { top: '50%' },
  hintPill: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    marginHorizontal: spacing.xl,
  },
  hint: { textAlign: 'center' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', gap: spacing.md },
  busy: { alignItems: 'center', gap: spacing.sm, height: 80, justifyContent: 'center' },
  shutter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#FFFFFF' },
  glass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  glassQuiet: { minHeight: 44, paddingHorizontal: spacing.lg },
  glassLabel: { fontWeight: '600' },
});
