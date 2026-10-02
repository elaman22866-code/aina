import { type ReactNode, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { motion } from '@/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Кольцо оценки: диск цвета светофора и дуга, которая после скана «набирает» оценку
 * от нуля до N из 100. Это единственный авторский момент карточки — человек ждёт вердикт,
 * и дуга показывает величину раньше, чем он прочтёт цифру. 700 мс с сильным замедлением,
 * с «Уменьшением движения» дуга сразу стоит на месте.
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
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withDelay(
        motion.fast,
        withTiming(share, { duration: motion.focal, easing: motion.easing, reduceMotion: ReduceMotion.System }),
      ),
    );
  }, [share, progress]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: length * (1 - progress.get()) }));

  return (
    <View style={{ width: size, height: size }}>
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
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
