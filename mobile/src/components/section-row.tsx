import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/**
 * Строка списка: слева название и пояснение, справа значение и шеврон.
 * Без `onPress` это просто строка — шеврон не рисуется, чтобы не обещать нажатие,
 * которого нет.
 */
export function SectionRow({
  title,
  subtitle,
  value,
  left,
  onPress,
  last,
}: {
  title: string;
  subtitle?: string;
  value?: string;
  left?: ReactNode;
  onPress?: () => void;
  /** Последняя строка в карточке — без нижней черты */
  last?: boolean;
}) {
  const palette = usePalette();
  const content = (
    <View style={[styles.row, !last && { borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth }]}>
      {left ? <View style={styles.left}>{left}</View> : null}
      <View style={styles.texts}>
        <ThemedText variant="callout">{title}</ThemedText>
        {subtitle ? (
          <ThemedText variant="footnote" tone="muted">
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {value ? (
        <ThemedText variant="callout" tone="muted" style={styles.value}>
          {value}
        </ThemedText>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={palette.muted} /> : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      style={({ pressed }) => [pressed && { backgroundColor: palette.surfaceAlt, borderRadius: radius.sm }]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET,
    paddingVertical: spacing.sm,
  },
  left: { minWidth: 24, alignItems: 'center' },
  texts: { flex: 1, gap: 2 },
  value: { textAlign: 'right', flexShrink: 0 },
});
