import { useEffect } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { radius, spacing, usePalette } from '@/theme';

/**
 * Заглушка на время загрузки. Пульсация мягкая и медленная: это фон, а не то,
 * на что нужно смотреть. Размеры задаются снаружи — скелетон должен повторять
 * будущее содержимое, иначе экран «прыгнет», когда данные придут.
 */
export function Skeleton({ width, height = 16, style }: { width?: number | string; height?: number; style?: ViewStyle }) {
  const palette = usePalette();
  const pulse = useSharedValue(0.5);

  useEffect(() => {
    pulse.value = withRepeat(withTiming(1, { duration: 900 }), -1, true);
  }, [pulse]);

  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width: width as number, height, borderRadius: radius.sm, backgroundColor: palette.surfaceAlt }, animated, style]}
    />
  );
}

/** Скелетон карточки товара: плашка вердикта, заголовок и несколько строк. */
export function ProductSkeleton() {
  return (
    <View style={styles.stack}>
      <Skeleton height={96} style={{ borderRadius: radius.md }} />
      <Skeleton width="70%" height={24} />
      <Skeleton width="45%" />
      <Skeleton height={120} style={{ borderRadius: radius.md }} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { padding: spacing.lg, gap: spacing.md },
});
