// Градиенты на react-native-svg (входит в Expo Go): шапки экранов, плашка вердикта.
// Отсюда же берёт свои помощники дашборд реестра.

import { useCallback, useId, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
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
 * Фон шапки: диагональ из глубокого синего в бирюзу, свечение в правом верхнем углу
 * и два мягких круга. Текст ставится слева сверху — там градиент темнее всего, и белый
 * текст читается с запасом. Цвета по умолчанию — из палитры, их можно заменить
 * (плашка вердикта рисует так свой цвет светофора).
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
  const id = useSvgId('hero');
  const [{ width, height }, onLayout] = useFillSize();
  const glowColor = glow === undefined ? palette.heroGlow : glow;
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
              <RadialGradient id={`${id}-r`} cx="1" cy="0" r="1.2" fx="1" fy="0">
                <Stop offset="0" stopColor={glowColor} stopOpacity={glowOpacity} />
                <Stop offset="0.55" stopColor={glowColor} stopOpacity={0} />
              </RadialGradient>
            ) : null}
          </Defs>
          <Rect width={width} height={height} fill={`url(#${id}-l)`} />
          {glowColor ? <Rect width={width} height={height} fill={`url(#${id}-r)`} /> : null}
          {circles ? (
            <>
              <Circle cx={width - 48} cy={height + 10} r={Math.min(120, height * 0.9)} fill="#FFFFFF" opacity={0.07} />
              <Circle cx={width - 8} cy={height * 0.18} r={Math.min(56, height * 0.4)} fill="#FFFFFF" opacity={0.06} />
            </>
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}
