import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { usePalette } from '@/theme';

/**
 * Пончиковая диаграмма — как «Nutrition Breakdown» в образце: доли по кругу, в центре итог.
 * Доли идут по часовой стрелке от «двенадцати», между ними зазор цвета фона — так соседние доли
 * не сливаются даже без цвета. Диаграмма статичная: «авторский» момент карточки — кольцо оценки.
 * Подписи и проценты стоят рядом в легенде; для диктора — `label`.
 */
export function Donut({
  segments,
  size = 128,
  stroke = 16,
  label,
  children,
}: {
  segments: { key: string; value: number; color: string }[];
  size?: number;
  stroke?: number;
  label: string;
  children?: ReactNode;
}) {
  const palette = usePalette();
  const center = size / 2;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const visible = segments.filter((s) => s.value > 0);
  const total = visible.reduce((sum, s) => sum + s.value, 0);
  // Зазор в 2,5 px — и только если долей больше одной: у единственной доли кольцо сплошное.
  const gap = visible.length > 1 ? 2.5 : 0;
  let start = 0;

  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={center} cy={center} r={radius} stroke={palette.surfaceAlt} strokeWidth={stroke} fill="none" />
        {total > 0
          ? visible.map((segment) => {
              const arc = (segment.value / total) * length;
              const drawn = Math.max(0, arc - gap);
              const offset = start;
              start += arc;
              return (
                <Circle
                  key={segment.key}
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={segment.color}
                  strokeWidth={stroke}
                  fill="none"
                  strokeDasharray={`${drawn} ${length - drawn}`}
                  strokeDashoffset={-offset}
                  // Доли начинаются сверху, как стрелка часов, а не справа, как у SVG по умолчанию.
                  transform={`rotate(-90 ${center} ${center})`}
                />
              );
            })
          : null}
      </Svg>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
});
