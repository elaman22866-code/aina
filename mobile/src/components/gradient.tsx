// Градиенты на react-native-svg (входит в Expo Go): пастельные шапки экранов, сцена с фото товара,
// экран приветствия. Отсюда же берёт свои помощники дашборд реестра.

import { useCallback, useId, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, useColorScheme, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { usePalette } from '@/theme';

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
 * Пастельный фон «свежего» мира: диагональ из мятного в персиковый, розовое свечение в правом
 * верхнем углу и два светлых пятна-блика — как в образцах. Текст на нём тёмный (в тёмной теме —
 * светлый на глубоких зелёно-коричневых тонах), контраст от 4,7 : 1 по всей площади.
 * Цвета можно заменить: `glow={null}` — без свечения, `circles={false}` — без бликов.
 */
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
  const darkScheme = useColorScheme() === 'dark';
  const id = useSvgId('hero');
  const [{ width, height }, onLayout] = useFillSize();
  const glowColor = glow === undefined ? palette.heroGlow : glow;
  // Блики — белые: на пастели заметные, на тёмной подложке еле видные, чтобы не «серели».
  const blob = darkScheme ? 0.035 : 0.42;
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
            <>
              <Circle cx={width - 36} cy={height * 0.12} r={Math.min(72, height * 0.45)} fill="#FFFFFF" opacity={blob} />
              <Circle cx={width * 0.08} cy={height + 24} r={Math.min(110, height * 0.8)} fill="#FFFFFF" opacity={blob * 0.7} />
            </>
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}
