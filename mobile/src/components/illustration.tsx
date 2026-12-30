import { useIsFocused } from 'expo-router';
import { Image, type ImageSource } from 'expo-image';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';

import type { CategoryKey } from '@/lib/categories';
import { springs, useScheme } from '@/theme';

import { useSvgId } from './gradient';

/**
 * 3D-иллюстрации AINA — один стиль на всё приложение: мягкий матовый «клей», свет сверху слева,
 * вид чуть сверху, цвета из палитры (изумрудный, мятный, бежевый, сливочный, тёплый коричневый).
 * Красного и жёлтого в декоре нет: они заняты светофором оценки.
 *
 * Настоящие рендеры (PNG/WebP @2x/@3x с прозрачным фоном, `assets/images/3d/`) подключаются в RENDERS —
 * одна строка на картинку, список и общий промпт — `docs/3d-assets.md`. Пока рендера нет, рисуется
 * SVG-заглушка в том же стиле, чтобы экраны уже выглядели как задумано.
 */
export type IllustrationName =
  | 'welcome'
  | 'onboarding'
  | 'empty-history'
  | 'empty-favorites'
  | 'empty-search'
  | 'not-found'
  | 'camera'
  | 'success'
  | 'care'
  | 'halal'
  | 'registry'
  | 'assistant'
  | `category-${CategoryKey}`;

/** Готовые рендеры. Пример: `'not-found': require('../../assets/images/3d/not-found.png'),` */
const RENDERS: Partial<Record<IllustrationName, ImageSource | number>> = {
  'category-dairy': require('../../assets/images/3d/category-dairy.png'),
  'category-sweets': require('../../assets/images/3d/category-sweets.png'),
  'category-drinks': require('../../assets/images/3d/category-drinks.png'),
  'category-snacks': require('../../assets/images/3d/category-snacks.png'),
  'category-bread': require('../../assets/images/3d/category-bread.png'),
  'category-meat': require('../../assets/images/3d/category-meat.png'),
  'category-grains': require('../../assets/images/3d/category-grains.png'),
  'category-sauces': require('../../assets/images/3d/category-sauces.png'),
  'category-kids': require('../../assets/images/3d/category-kids.png'),
};

// --- Заглушки -------------------------------------------------------------------------------------

/** Три ступени «клея»: блик, основной тон, тень. Свет сверху слева — градиент идёт к правому низу. */
const TONES = {
  emerald: ['#4FB48C', '#0E7A58', '#07513A'],
  mint: ['#F4FCF8', '#CDEEDD', '#94D3B5'],
  beige: ['#FFF9F2', '#F1DCC4', '#D2AE88'],
  cream: ['#FFFFFF', '#F3F0E9', '#D6CFC1'],
  brown: ['#C29270', '#8A5A3B', '#5A3722'],
} as const;
type Tone = keyof typeof TONES;

/** Слой заглушки: фигура «клея» или линия-деталь поверх неё. */
type Layer = { d: string; tone: Tone } | { d: string; line: string; width?: number };

const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const rrect = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
/** Лист AINA (как в логотипе), вписанный в квадрат со стороной s. */
const leaf = (x: number, y: number, s: number) => {
  const p = (a: number, b: number) => `${x + (a * s) / 100} ${y + (b * s) / 100}`;
  return `M${p(16, 84)}C${p(6, 46)} ${p(38, 10)} ${p(88, 12)}C${p(90, 60)} ${p(58, 94)} ${p(16, 84)}Z`;
};
const vein = (x: number, y: number, s: number) =>
  `M${x + 0.2 * s} ${y + 0.8 * s}C${x + 0.42 * s} ${y + 0.62 * s} ${x + 0.58 * s} ${y + 0.42 * s} ${x + 0.76 * s} ${y + 0.22 * s}`;

const WHITE = '#FFFFFF';
const INK = '#07513A';

const SCENES: Record<IllustrationName, Layer[]> = {
  welcome: [
    { d: 'M18 74c0-8 19-14 42-14s42 6 42 14-19 22-42 22-42-14-42-22Z', tone: 'cream' },
    { d: 'M26 72c0-5 15-9 34-9s34 4 34 9-15 12-34 12-34-7-34-12Z', tone: 'mint' },
    { d: leaf(34, 24, 52), tone: 'emerald' },
    { d: vein(34, 24, 52), line: WHITE, width: 3 },
    { d: rrect(82, 40, 16, 30, 7), tone: 'beige' },
    { d: circle(28, 50, 9), tone: 'beige' },
  ],
  onboarding: [
    { d: rrect(28, 18, 64, 80, 14), tone: 'mint' },
    { d: rrect(48, 12, 24, 12, 6), tone: 'emerald' },
    { d: circle(44, 46, 6), tone: 'emerald' },
    { d: 'M56 46h22', line: INK, width: 4 },
    { d: circle(44, 64, 6), tone: 'emerald' },
    { d: 'M56 64h18', line: INK, width: 4 },
    { d: circle(44, 82, 6), tone: 'cream' },
    { d: 'M56 82h14', line: '#94D3B5', width: 4 },
  ],
  'empty-history': [
    { d: 'M22 52h76l-8 40a8 8 0 0 1-8 6H38a8 8 0 0 1-8-6Z', tone: 'beige' },
    { d: 'M38 52c0-16 10-26 22-26s22 10 22 26', line: '#0E7A58', width: 6 },
    { d: rrect(18, 46, 84, 12, 6), tone: 'cream' },
  ],
  'empty-favorites': [
    { d: 'M60 96S22 74 22 48a18 18 0 0 1 38-8 18 18 0 0 1 38 8c0 26-38 48-38 48Z', tone: 'mint' },
    { d: leaf(44, 36, 34), tone: 'emerald' },
    { d: vein(44, 36, 34), line: WHITE, width: 2.5 },
  ],
  'empty-search': [
    { d: 'M74 76l18 18', line: '#5A3722', width: 10 },
    { d: circle(54, 54, 30), tone: 'emerald' },
    { d: circle(54, 54, 21), tone: 'mint' },
    { d: 'M42 46a14 14 0 0 1 12-8', line: WHITE, width: 4 },
  ],
  'not-found': [
    { d: 'M60 30l34 14v38L60 98 26 82V44Z', tone: 'beige' },
    { d: 'M60 30l34 14-34 14-34-14Z', tone: 'cream' },
    { d: 'M60 58v40', line: '#D2AE88', width: 2 },
    { d: 'M41 64a7 7 0 0 1 13 3c0 5-7 6-7 10', line: '#0E7A58', width: 4.5 },
    { d: 'M47 85h.01', line: '#0E7A58', width: 6 },
  ],
  camera: [
    { d: rrect(18, 36, 84, 58, 16), tone: 'mint' },
    { d: rrect(42, 26, 36, 16, 7), tone: 'mint' },
    { d: circle(60, 65, 20), tone: 'emerald' },
    { d: circle(60, 65, 11), tone: 'cream' },
    { d: circle(86, 50, 4), tone: 'beige' },
  ],
  success: [
    { d: circle(60, 58, 34), tone: 'emerald' },
    { d: 'M45 58l10 10 20-20', line: WHITE, width: 7 },
    { d: leaf(78, 18, 26), tone: 'mint' },
  ],
  care: [
    { d: rrect(20, 40, 80, 56, 16), tone: 'cream' },
    { d: 'M46 40v-6a6 6 0 0 1 6-6h16a6 6 0 0 1 6 6v6', line: '#D2AE88', width: 6 },
    { d: rrect(53, 52, 14, 34, 5), tone: 'emerald' },
    { d: rrect(43, 62, 34, 14, 5), tone: 'emerald' },
  ],
  halal: [
    { d: 'M46 66l-8 32 22-10 22 10-8-32Z', tone: 'mint' },
    { d: circle(60, 50, 28), tone: 'emerald' },
    { d: circle(60, 50, 19), tone: 'emerald' },
    { d: 'M49 50l8 8 14-14', line: WHITE, width: 6 },
  ],
  registry: [
    { d: 'M60 18l34 12v26c0 22-15 36-34 44-19-8-34-22-34-44V30Z', tone: 'mint' },
    { d: 'M60 30l22 8v18c0 15-10 25-22 31-12-6-22-16-22-31V38Z', tone: 'emerald' },
    { d: 'M50 58l7 7 14-14', line: WHITE, width: 6 },
  ],
  assistant: [
    { d: 'M60 20c24 0 40 15 40 34S84 88 60 88c-5 0-10-1-14-2l-20 10 6-17c-7-6-12-15-12-25 0-19 16-34 40-34Z', tone: 'mint' },
    { d: leaf(42, 32, 36), tone: 'emerald' },
    { d: vein(42, 32, 36), line: WHITE, width: 2.5 },
  ],
  'category-dairy': [
    { d: 'M38 44l8-16h28l8 16v46a8 8 0 0 1-8 8H46a8 8 0 0 1-8-8Z', tone: 'cream' },
    { d: 'M38 44l8-16h28l8 16Z', tone: 'mint' },
    { d: rrect(46, 58, 28, 22, 6), tone: 'mint' },
  ],
  'category-sweets': [
    { d: rrect(30, 22, 60, 78, 12), tone: 'brown' },
    { d: 'M30 62h60M60 22v78M30 42h60M30 82h60', line: '#5A3722', width: 3 },
    { d: rrect(26, 70, 68, 32, 10), tone: 'mint' },
  ],
  'category-drinks': [
    { d: 'M48 34h24v10c8 6 10 12 10 20v26a8 8 0 0 1-8 8H46a8 8 0 0 1-8-8V64c0-8 2-14 10-20Z', tone: 'mint' },
    { d: rrect(50, 20, 20, 14, 5), tone: 'emerald' },
    { d: rrect(42, 62, 36, 20, 6), tone: 'cream' },
  ],
  'category-snacks': [
    { d: rrect(24, 40, 46, 46, 12), tone: 'beige' },
    { d: rrect(50, 30, 46, 46, 12), tone: 'beige' },
    { d: 'M62 44h.01M84 44h.01M62 62h.01M84 62h.01M73 53h.01', line: '#D2AE88', width: 5 },
  ],
  'category-bread': [
    { d: 'M20 66c0-20 18-34 40-34s40 14 40 34v18a10 10 0 0 1-10 10H30a10 10 0 0 1-10-10Z', tone: 'beige' },
    { d: 'M42 46l-6 14M60 42l-4 16M78 46l-2 14', line: '#D2AE88', width: 4 },
  ],
  'category-meat': [
    { d: 'M30 46c0-16 14-26 30-26 18 0 32 14 32 30s-12 26-26 28l-12 6c-12 2-24-8-24-20Z', tone: 'brown' },
    { d: 'M46 82l-14 14', line: '#F3F0E9', width: 9 },
    { d: circle(28, 98, 7), tone: 'cream' },
  ],
  'category-grains': [
    { d: 'M18 60h84c0 22-18 36-42 36S18 82 18 60Z', tone: 'beige' },
    { d: 'M26 60c4-10 18-16 34-16s30 6 34 16Z', tone: 'cream' },
    { d: 'M44 52h.01M56 48h.01M68 52h.01M50 56h.01M62 56h.01M74 56h.01', line: '#D2AE88', width: 5 },
  ],
  'category-sauces': [
    { d: rrect(34, 40, 52, 58, 14), tone: 'emerald' },
    { d: rrect(38, 26, 44, 16, 6), tone: 'cream' },
    { d: rrect(42, 58, 36, 22, 6), tone: 'cream' },
  ],
  'category-kids': [
    { d: circle(38, 40, 12), tone: 'beige' },
    { d: circle(82, 40, 12), tone: 'beige' },
    { d: circle(60, 64, 32), tone: 'beige' },
    { d: circle(60, 74, 12), tone: 'cream' },
    { d: 'M48 58h.01M72 58h.01M57 72h6', line: '#5A3722', width: 5 },
  ],
};

/** Ниже этого размера предмет кадрируется плотнее и без тени: в чипе 30 pt тень съела бы половину силуэта. */
const SMALL = 72;

function Placeholder({ name, size }: { name: IllustrationName; size: number }) {
  const small = size < SMALL;
  const dark = useScheme() === 'dark';
  const prefix = useSvgId(`clay-${name}`);
  const layers = SCENES[name];
  const used = [...new Set(layers.flatMap((layer) => ('tone' in layer ? [layer.tone] : [])))];
  return (
    <Svg width={size} height={size} viewBox={small ? '14 12 92 92' : '0 0 120 120'}>
      <Defs>
        {used.map((tone) => (
          <LinearGradient key={tone} id={`${prefix}-${tone}`} x1="0.15" y1="0.05" x2="0.85" y2="1">
            <Stop offset="0" stopColor={TONES[tone][0]} />
            <Stop offset="0.45" stopColor={TONES[tone][1]} />
            <Stop offset="1" stopColor={TONES[tone][2]} />
          </LinearGradient>
        ))}
        <RadialGradient id={`${prefix}-ground`} cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={dark ? '#000000' : '#0B3D2C'} stopOpacity={dark ? 0.45 : 0.16} />
          <Stop offset="1" stopColor={dark ? '#000000' : '#0B3D2C'} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {/* Мягкая тень под предметом: вид чуть сверху, предмет стоит на поверхности. */}
      {small ? null : <Ellipse cx="60" cy="104" rx="38" ry="7" fill={`url(#${prefix}-ground)`} />}
      <G>
        {layers.map((layer, index) =>
          'tone' in layer ? (
            <Path key={index} d={layer.d} fill={`url(#${prefix}-${layer.tone})`} />
          ) : (
            <Path
              key={index}
              d={layer.d}
              stroke={layer.line}
              strokeWidth={layer.width ?? 3}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          ),
        )}
      </G>
    </Svg>
  );
}

// --- Компонент ------------------------------------------------------------------------------------

const BREATH = 2600;

/**
 * Иллюстрация. `breathe` — предмет еле заметно «дышит» (1 → 1,02, медленно): для пустых состояний,
 * которые видят редко. Касание — короткое «нажатие» пружиной без перелёта. Петля стоит на паузе вне
 * фокуса и выключена при «Уменьшении движения» — как линия сканера. Для чтения с экрана скрыта:
 * смысл несёт текст рядом.
 */
export function Illustration({ name, size = 160, breathe = false }: { name: IllustrationName; size?: number; breathe?: boolean }) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const breath = useSharedValue(1);
  const press = useSharedValue(1);
  const alive = breathe && focused && !reduced;

  useEffect(() => {
    if (!alive) {
      cancelAnimation(breath);
      breath.set(withTiming(1, { duration: 200 }));
      return;
    }
    const half = { duration: BREATH, easing: Easing.inOut(Easing.sin) };
    breath.set(withRepeat(withSequence(withTiming(1.02, half), withTiming(1, half)), -1));
    return () => cancelAnimation(breath);
  }, [alive, breath]);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: breath.get() * press.get() }] }));
  const render = RENDERS[name];

  const art = (
    <Animated.View style={[{ width: size, height: size }, style]}>
      {render ? <Image source={render} style={{ width: size, height: size }} contentFit="contain" /> : <Placeholder name={name} size={size} />}
    </Animated.View>
  );

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.box}>
      {breathe ? (
        // Отклик на касание есть только у «живых» иллюстраций пустых экранов — это маленькая награда
        // за любопытство, а не кнопка: действия рядом.
        <Pressable
          onPressIn={() => !reduced && press.set(withSpring(0.95, springs.snappy))}
          onPressOut={() => press.set(withSpring(1, springs.calm))}
        >
          {art}
        </Pressable>
      ) : (
        art
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
