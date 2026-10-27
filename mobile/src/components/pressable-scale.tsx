import { type ReactNode, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';

import { motion, shadows } from '@/theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Нажимаемое с откликом: на касании элемент чуть «проседает» (scale 0.97 за 120 мс) — ровно
 * в момент нажатия, а не после отпускания, поэтому кнопка ощущается живой. Переход —
 * CSS-переход Reanimated, без shared value: у нажатия два состояния, кадров считать не нужно.
 *
 * С «Уменьшением движения» вместо масштаба — лёгкое затемнение: отклик остаётся, движения нет.
 * Строки на всю ширину так не делают — у них подсвечивается фон (масштаб строки читается
 * как «сжался весь экран»).
 */
export function PressableScale({
  style,
  children,
  scaleTo = 0.97,
  lift = false,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  scaleTo?: number;
  /**
   * Плитка-вход в раздел: при нажатии не проседает, а чуть «приподнимается» (1,02 и тень плавающего
   * элемента) — переход в раздел читается продолжением плитки.
   */
  lift?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();
  const down = pressed && !disabled;
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      pressRetentionOffset={16}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={[
        style,
        styles.transition,
        reduced ? { opacity: down ? 0.7 : 1 } : { transform: [{ scale: down ? (lift ? 1.02 : scaleTo) : 1 }] },
        lift && down && !reduced && shadows.float,
      ]}
    >
      {children}
    </AnimatedPressable>
  );
}

// css.create, а не StyleSheet.create: у стилей React Native нет типов CSS-переходов Reanimated.
const styles = css.create({
  transition: {
    transitionProperty: ['transform', 'opacity'],
    transitionDuration: motion.press,
    transitionTimingFunction: motion.cssEasing,
  },
});
