import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { motion, springs } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Когда «печать» касается бумаги — в этот момент вибрация вердикта совпадает с картинкой. */
export const SEAL_IMPACT_MS = motion.fast + 200;

/**
 * Число, которое набирается от нуля до цели за то же время и с тем же замедлением, что дуга кольца:
 * цифра и дуга растут вместе. Табличные цифры (`fontVariant`) у текста обязательны — иначе ширина прыгает.
 * С «Уменьшением движения» сразу показывает итог.
 */
export function useCountUp(target: number, duration = motion.focal, delay = motion.fast) {
  const reduced = useReducedMotion();
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const startAt = Date.now() + delay;
    const tick = () => {
      const progress = Math.min(1, Math.max(0, (Date.now() - startAt) / duration));
      // Замедление «четвёртой степени» — близко к motion.easing, которым едет дуга.
      setValue(Math.round(target * (1 - (1 - progress) ** 4)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, delay, reduced]);
  return reduced ? target : value;
}

/**
 * Кольцо оценки — фирменный момент AINA, «печать вердикта». После скана кольцо опускается на плашку
 * как печать: из 82 % размера с одной упругой отдачей (`springs.seal`, единственная пружина
 * с перелётом в приложении), а дуга и цифра внутри одновременно набирают оценку от нуля до N из 100.
 * Человек ждёт вердикт — и видит величину раньше, чем прочтёт цифру. Всё остальное в интерфейсе
 * движется тихо, чтобы этот момент запоминался. С «Уменьшением движения» кольцо сразу стоит на месте.
 *
 * Конечное значение передаётся и обычным свойством: там, где анимированные свойства SVG
 * не применяются (браузер), кольцо всё равно показывает верную оценку.
 */
export function ScoreRing({
  score,
  size = 64,
  stroke = 4,
  fill,
  track,
  arc,
  children,
}: {
  score: number;
  size?: number;
  stroke?: number;
  /** Диск внутри — цвет светофора состава */
  fill: string;
  /** Пустая часть кольца */
  track: string;
  /** Набранная часть кольца */
  arc: string;
  children?: ReactNode;
}) {
  const share = Math.min(100, Math.max(0, score)) / 100;
  const center = size / 2;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const stamp = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    progress.set(
      withDelay(
        motion.fast,
        withTiming(share, { duration: motion.focal, easing: motion.easing, reduceMotion: ReduceMotion.System }),
      ),
    );
  }, [share, progress]);

  useEffect(() => {
    stamp.set(withDelay(motion.fast, withSpring(1, { ...springs.seal, reduceMotion: ReduceMotion.System })));
  }, [stamp]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - progress.get()) }));
  // Масштаб пружинит (пространственное движение), прозрачность — нет: она набирается быстро и без отдачи.
  const sealStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, stamp.get() * 2.5),
    transform: [{ scale: 0.82 + 0.18 * stamp.get() }],
  }));

  return (
    <Animated.View style={[{ width: size, height: size }, sealStyle]}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={center} cy={center} r={radius - stroke / 2} fill={fill} />
        <Circle cx={center} cy={center} r={radius} stroke={track} strokeWidth={stroke} fill="none" />
        {share > 0 ? (
          <AnimatedCircle
            cx={center}
            cy={center}
            r={radius}
            stroke={arc}
            strokeWidth={stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${length} ${length}`}
            strokeDashoffset={length * (1 - share)}
            animatedProps={animatedProps}
            // Дуга начинается сверху, как стрелка часов, а не справа, как у SVG по умолчанию.
            transform={`rotate(-90 ${center} ${center})`}
          />
        ) : null}
      </Svg>
      <Animated.View style={styles.content}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  content: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
