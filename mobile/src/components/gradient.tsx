// Градиенты на react-native-svg (входит в Expo Go): пастельные шапки экранов, сцена с фото товара,
// экран приветствия. Отсюда же берёт свои помощники дашборд реестра.

import { useCallback, useId, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { usePalette, useScheme } from '@/theme';

/** Уникальный id для градиента SVG: в браузере все id на странице общие. */
export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/**
 * Размер слоя на всю площадь родителя (`fillLayer`). SVG получает этот размер числами:
 * «100%» у абсолютного SVG на iOS считается без отступов родителя и не пересчитывается,
 * когда родитель растёт, а в браузере без размеров SVG рисуется 300 × 150.
 */
export function useFillSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
  }, []);
  return [size, onLayout] as const;
}

export const gradientStyles = StyleSheet.create({
  fillLayer: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
});

/**
 * Пастельный фон «свежего» мира: диагональ из мятного в персиковый, тёплое свечение в правом верхнем
 * углу и светлый силуэт листа AINA, уходящий за правый край. Лист вместо прежних круглых «пузырей»:
 * безликие круги на пастели — примета шаблонного интерфейса, а лист — знак AINA, тот же, что в логотипе.
 * Текст на фоне тёмный (в тёмной теме — светлый на глубоких зелёно-коричневых тонах), контраст
 * от 4,7 : 1 по всей площади. `glow={null}` — без свечения, `circles={false}` — без листа.
 */
/** Внешний лист знака AINA (components/logo.tsx), сетка 100 × 100. */
const LEAF = 'M16 84 C 6 46 38 10 88 12 C 90 60 58 94 16 84 Z';

export function HeroGradient({
  from,
  to,
  glow,
  glowOpacity = 0.9,
  circles = true,
}: {
  from?: string;
  to?: string;
  /** Цвет свечения в правом верхнем углу; null — без свечения */
  glow?: string | null;
  glowOpacity?: number;
  circles?: boolean;
}) {
  const palette = usePalette();
  const darkScheme = useScheme() === 'dark';
  const id = useSvgId('hero');
  const [{ width, height }, onLayout] = useFillSize();
  const glowColor = glow === undefined ? palette.heroGlow : glow;
  // Лист — белый: на пастели заметный, на тёмной подложке еле видный, чтобы не «серел».
  const blob = darkScheme ? 0.04 : 0.4;
  // Размер от высоты шапки, но не больше 260: в высокой шапке лист не должен стать главным героем.
  const leaf = Math.min(260, Math.max(140, height * 1.25));
  return (
    <View style={gradientStyles.fillLayer} onLayout={onLayout}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={`${id}-l`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={from ?? palette.heroFrom} />
              <Stop offset="1" stopColor={to ?? palette.heroTo} />
            </LinearGradient>
            {glowColor ? (
              <RadialGradient id={`${id}-r`} cx="1" cy="0" r="1.1" fx="1" fy="0">
                <Stop offset="0" stopColor={glowColor} stopOpacity={glowOpacity} />
                <Stop offset="0.6" stopColor={glowColor} stopOpacity={0} />
              </RadialGradient>
            ) : null}
          </Defs>
          <Rect width={width} height={height} fill={`url(#${id}-l)`} />
          {glowColor ? <Rect width={width} height={height} fill={`url(#${id}-r)`} /> : null}
          {circles ? (
            <G transform={`translate(${width - leaf * 0.58} ${-leaf * 0.22}) scale(${leaf / 100})`} opacity={blob}>
              {/* Контур листа из логотипа (сетка 100 × 100). */}
              <Path d={LEAF} fill="#FFFFFF" />
            </G>
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}
