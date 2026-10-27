import { useEffect } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { LogoMark } from './logo';

/**
 * Загрузка на весь экран — фирменный лист AINA вместо системного колёсика: лист мягко «дышит»
 * (масштаб 0,9 ↔ 1 и прозрачность), как живой. Это ожидание, а не украшение, поэтому ритм спокойный
 * и ровный (Easing.inOut). С «Уменьшением движения» лист стоит на месте. Диктору лист не нужен —
 * рядом подпись «Загружаем…» или заголовок экрана.
 */
export function LeafLoader({ size = 44 }: { size?: number }) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    pulse.set(withRepeat(withTiming(0, { duration: 720, easing: Easing.inOut(Easing.sin) }), -1, true));
    return () => cancelAnimation(pulse);
  }, [reduced, pulse]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.6 + 0.4 * pulse.get(),
    transform: [{ scale: 0.9 + 0.1 * pulse.get() }],
  }));

  return (
    <Animated.View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LogoMark size={size} />
    </Animated.View>
  );
}
