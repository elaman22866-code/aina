// Градиенты на react-native-svg (входит в Expo Go): светлый верх экранов и фирменная зелёная заливка кнопок
// и баннеров. Отсюда же берёт свои помощники дашборд реестра.

import { useCallback, useId, useState } from 'react';
import { type LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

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

/** Верх экрана: светлая мята сверху вниз растворяется в фоне. Без свечений и украшений — тихая подложка. */
export function HeroGradient({ from, to }: { from?: string; to?: string }) {
  const palette = usePalette();
  const id = useSvgId('hero');
  const [{ width, height }, onLayout] = useFillSize();
  return (
    <View style={gradientStyles.fillLayer} onLayout={onLayout}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={from ?? palette.heroFrom} />
              <Stop offset="1" stopColor={to ?? palette.heroTo} />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * Фирменная зелёная заливка: главные кнопки, карточка «Сканировать продукт», кнопка сканера, баннер HALAL.
 * Скругляет себя сама (`radius`), поэтому родителю не нужен `overflow: 'hidden'` и тень на iOS не обрезается.
 * Родителю задавать `backgroundColor: palette.buttonTo` — его видно до первой раскладки. Текст — `onButton`.
 */
export function BrandGradient({ radius = 0 }: { radius?: number }) {
  const palette = usePalette();
  const id = useSvgId('brand');
  const [{ width, height }, onLayout] = useFillSize();
  return (
    <View style={gradientStyles.fillLayer} onLayout={onLayout}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0.35" y2="1">
              <Stop offset="0" stopColor={palette.buttonFrom} />
              <Stop offset="1" stopColor={palette.buttonTo} />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} rx={radius} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}
