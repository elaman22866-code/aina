import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { radius, shadows, spacing, TOUCH_TARGET, typography, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

type ButtonVariant = 'primary' | 'secondary' | 'danger';
type ButtonSize = 'md' | 'sm';

/**
 * Кнопка. Вид задаётся `variant`, размер — `size`; состояния (нажата, выключена, ждёт)
 * встроены, чтобы экраны не изобретали их каждый раз по-своему.
 */
export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  loading,
  style,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const palette = usePalette();
  const background = variant === 'primary' ? palette.accent : variant === 'danger' ? palette.danger : 'transparent';
  const color = variant === 'secondary' ? palette.accent : palette.onAccent;
  const small = size === 'sm';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: background, borderColor: variant === 'secondary' ? palette.accent : background },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 20} color={color} /> : null}
          <Text
            maxFontSizeMultiplier={1.6}
            style={[small ? typography.subhead : typography.headline, { color, fontWeight: '600' }]}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const palette = usePalette();
  return (
    <View style={[styles.card, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }, style]}>
      {children}
    </View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <ThemedText variant="section" tone="muted">{children}</ThemedText>;
}

export function CenteredState({ title, text, children }: { title?: string; text?: string; children?: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={[styles.centered, { backgroundColor: palette.background }]}>
      {title ? (
        <ThemedText variant="title3" style={styles.center}>
          {title}
        </ThemedText>
      ) : null}
      {text ? (
        <ThemedText variant="subhead" tone="muted" style={styles.center}>
          {text}
        </ThemedText>
      ) : null}
      {children}
    </View>
  );
}

/** Пусто — но не пугающе: значок, объяснение почему пусто и что можно сделать. */
export function EmptyState({
  icon = 'file-tray-outline',
  title,
  text,
  action,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  text?: string;
  action?: { title: string; onPress: () => void };
}) {
  const palette = usePalette();
  return (
    <CenteredState title={title} text={text}>
      <Ionicons name={icon} size={48} color={palette.muted} style={styles.emptyIcon} />
      {action ? <Button title={action.title} variant="secondary" onPress={action.onPress} /> : null}
    </CenteredState>
  );
}

export function Loading({ label }: { label?: string }) {
  const palette = usePalette();
  return (
    <CenteredState>
      <ActivityIndicator size="large" color={palette.accent} />
      {label ? (
        <ThemedText variant="subhead" tone="muted">
          {label}
        </ThemedText>
      ) : null}
    </CenteredState>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1.5,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { minHeight: TOUCH_TARGET, paddingHorizontal: spacing.lg, borderRadius: radius.sm },
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  center: { textAlign: 'center' },
  emptyIcon: { opacity: 0.8 },
  // Переключатель поверх камеры — тёмная полупрозрачная подложка в обеих темах.
  segmented: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.lg, padding: 4 },
  segment: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
  segmentActive: { backgroundColor: '#FFFFFF' },
  segmentText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  segmentTextActive: { color: '#13201B' },
});
