import { StyleSheet, View } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';

import { usePalette } from '@/theme';

/** Точка подпрыгивает и светлеет, потом опускается и бледнеет; три точки — с задержкой волной. */
const BOUNCE = css.keyframes({
  '0%': { opacity: 0.35, transform: [{ translateY: 0 }] },
  '30%': { opacity: 1, transform: [{ translateY: -4 }] },
  '60%': { opacity: 0.35, transform: [{ translateY: 0 }] },
  '100%': { opacity: 0.35, transform: [{ translateY: 0 }] },
});

/** С «Уменьшением движения» точки не прыгают, а только мерцают: ожидание видно и так. */
const FADE = css.keyframes({
  '0%': { opacity: 0.35 },
  '30%': { opacity: 1 },
  '60%': { opacity: 0.35 },
  '100%': { opacity: 0.35 },
});

const dot = css.create({
  base: {
    animationDuration: 1100,
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-in-out',
  },
  second: { animationDelay: 160 },
  third: { animationDelay: 320 },
});

/**
 * «Печатает…»: пока ассистент ищет по каталогу или ждёт нейросеть. Это честное ожидание —
 * ответ ещё не готов, — поэтому показываем живое движение, а не застывший значок загрузки.
 */
export function TypingDots() {
  const palette = usePalette();
  const reduced = useReducedMotion();
  const animation = { animationName: reduced ? FADE : BOUNCE };
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[undefined, dot.second, dot.third].map((delay, index) => (
        <Animated.View key={index} style={[styles.dot, { backgroundColor: palette.accent }, dot.base, animation, delay]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 18 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
