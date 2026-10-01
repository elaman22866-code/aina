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

/**
 * Пусто — но не пугающе: значок, объяснение почему пусто и что можно сделать.
 * Значок сверху, в мягком круге: глаз сначала узнаёт, о чём экран, потом читает.
 */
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
    <View style={[styles.centered, { backgroundColor: palette.background }]}>
      <View style={[styles.emptyIcon, { backgroundColor: palette.surfaceAlt }]} importantForAccessibility="no-hide-descendants">
        <Ionicons name={icon} size={30} color={palette.accent} />
      </View>
      <View style={styles.emptyText}>
        <ThemedText variant="title3" style={styles.center}>
          {title}
        </ThemedText>
        {text ? (
          <ThemedText variant="subhead" tone="muted" style={styles.center}>
            {text}
          </ThemedText>
        ) : null}
      </View>
      {action ? <Button title={action.title} variant="secondary" size="sm" onPress={action.onPress} /> : null}
    </View>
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

/**
 * Переключатель из нескольких вариантов.
 * `overlay` — поверх камеры: тёмная подложка в обеих темах. `surface` — внутри карточки:
 * светлая дорожка из палитры и выбранный вариант «приподнят», как системный segmented control.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  tone = 'overlay',
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  tone?: 'overlay' | 'surface';
}) {
  const palette = usePalette();
  const surface = tone === 'surface';
  return (
    <View
      style={[styles.segmented, surface && { backgroundColor: palette.surfaceAlt, borderRadius: radius.md }]}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[
              styles.segment,
              surface && styles.segmentSurface,
              active && (surface ? [shadows.card, { backgroundColor: palette.surface }] : styles.segmentActive),
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.6}
              style={[
                styles.segmentText,
                active && styles.segmentTextActive,
                surface && { color: active ? palette.text : palette.muted },
              ]}
            >
              {option.label}
            </Text>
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
  emptyIcon: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  emptyText: { gap: spacing.xs, maxWidth: 320 },
  // Переключатель поверх камеры — тёмная полупрозрачная подложка в обеих темах.
  segmented: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.lg, padding: 4 },
  segment: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
  segmentActive: { backgroundColor: '#FFFFFF' },
  // Внутри карточки варианты делят дорожку поровну, как системный переключатель.
  segmentSurface: { flex: 1, alignItems: 'center', borderRadius: radius.sm },
  segmentText: { ...typography.subhead, color: '#FFFFFF', fontWeight: '600' },
  segmentTextActive: { color: '#13201B' },
});
