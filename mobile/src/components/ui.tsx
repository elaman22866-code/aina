import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { radius, spacing, usePalette } from '@/theme';

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  loading?: boolean;
}) {
  const palette = usePalette();
  const background = variant === 'primary' ? palette.accent : variant === 'danger' ? palette.danger : 'transparent';
  const color = variant === 'secondary' ? palette.accent : palette.onAccent;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderColor: variant === 'secondary' ? palette.accent : background },
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      {loading ? <ActivityIndicator color={color} /> : <Text style={[styles.buttonText, { color }]}>{title}</Text>}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const palette = usePalette();
  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }, style]}>{children}</View>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  const palette = usePalette();
  return <Text style={[styles.section, { color: palette.muted }]}>{children}</Text>;
}

export function CenteredState({ title, text, children }: { title?: string; text?: string; children?: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={[styles.centered, { backgroundColor: palette.background }]}>
      {title ? <Text style={[styles.stateTitle, { color: palette.text }]}>{title}</Text> : null}
      {text ? <Text style={[styles.stateText, { color: palette.muted }]}>{text}</Text> : null}
      {children}
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  const palette = usePalette();
  return (
    <CenteredState>
      <ActivityIndicator size="large" color={palette.accent} />
      {label ? <Text style={{ color: palette.muted }}>{label}</Text> : null}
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 16, fontWeight: '600' },
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  section: { fontSize: 13, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  stateTitle: { fontSize: 20, fontWeight: '600', textAlign: 'center' },
  stateText: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  // Переключатель поверх камеры — тёмная полупрозрачная подложка в обеих темах.
  segmented: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.lg, padding: 4 },
  segment: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
  segmentActive: { backgroundColor: '#FFFFFF' },
  segmentText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  segmentTextActive: { color: '#13201B' },
});
