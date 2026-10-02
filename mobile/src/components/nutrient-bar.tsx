import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { mixColors, motion, usePalette } from '@/theme';

/** Совсем маленькая доля всё равно видна полоской: иначе 1 % нормы выглядит как «нет данных». */
const MIN_VISIBLE = 0.025;

/**
 * Полоса доли дневной нормы. Дорожка — бледная ступень того же цвета, что и заливка, поэтому
 * уровень читается по всей полосе. Заливка растёт от нуля при появлении (500 мс, замедление):
 * сначала видно «сколько», потом — цифра рядом. Больше нормы — полоса во всю ширину, а точную
 * долю говорит подпись. Заливка без детей и абсолютная — анимация ширины не двигает соседей.
 */
export function NutrientBar({ share, color }: { share: number; color: string }) {
  const palette = usePalette();
  const target = share <= 0 ? 0 : Math.min(1, Math.max(MIN_VISIBLE, share));
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withDelay(motion.fast, withTiming(target, { duration: 500, easing: motion.easing, reduceMotion: ReduceMotion.System })),
    );
  }, [target, progress]);

  const fill = useAnimatedStyle(() => ({ width: `${progress.get() * 100}%` }));

  return (
    <View style={[styles.track, { backgroundColor: mixColors(color, palette.surface, 0.16) }]}>
      <Animated.View style={[styles.fill, { backgroundColor: color }, fill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4 },
});
