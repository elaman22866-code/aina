import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';

import { type Palette, radius, shadows, spacing, type Tint, TOUCH_TARGET, typography, usePalette, useTints } from '@/theme';

import { HeroGradient } from './gradient';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * `primary` — главное действие экрана, сочный зелёный. `secondary` — второе действие: мягкая зелёная
 * подложка и тёмно-зелёный текст. `danger` — необратимое (удалить данные). `plain` — белая кнопка
 * поверх пастели (экран приветствия).
 */
type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'plain';
type ButtonSize = 'md' | 'sm';

function buttonLook(variant: ButtonVariant, palette: Palette) {
  switch (variant) {
    case 'primary':
      return { background: palette.accent, border: palette.accent, color: palette.onAccent };
    case 'danger':
      return { background: palette.danger, border: palette.danger, color: palette.onAccent };
    case 'secondary':
      return { background: palette.accentSoft, border: palette.accentSoft, color: palette.accentInk };
    case 'plain':
      return { background: palette.surface, border: palette.border, color: palette.text };
  }
}

/**
 * Кнопка. Вид задаётся `variant`, размер — `size`; состояния (нажата, выключена, ждёт)
 * встроены, чтобы экраны не изобретали их каждый раз по-своему. Нажатие — лёгкое
 * «проседание» (PressableScale), выключенная — бледная и не нажимается.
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
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: ViewStyle;
}) {
  const palette = usePalette();
  const look = buttonLook(variant, palette);
  const small = size === 'sm';

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={[
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: look.background, borderColor: look.border },
        variant === 'primary' && !disabled && shadows.card,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={look.color} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={small ? 16 : 20} color={look.color} /> : null}
          <Text
            maxFontSizeMultiplier={1.6}
            style={[small ? typography.subhead : typography.headline, { color: look.color, fontWeight: '700' }]}
          >
            {title}
          </Text>
        </>
      )}
    </PressableScale>
  );
}

/** Белая карточка с крупным скруглением и мягкой тенью — основной строительный блок экранов. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const palette = usePalette();
  return (
    <View style={[styles.card, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }, style]}>
      {children}
    </View>
  );
}

/** Значок раздела в мягкой цветной подложке: подсказывает, где ты, и красит экран без шума. */
export function IconBadge({ icon, tint, size = 30 }: { icon: IconName; tint: Tint; size?: number }) {
  const tints = useTints();
  return (
    <View
      style={[styles.badge, { width: size, height: size, borderRadius: Math.round(size / 3), backgroundColor: tints[tint].soft }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons name={icon} size={Math.round(size * 0.55)} color={tints[tint].ink} />
    </View>
  );
}

/**
 * Заголовок раздела: жирный, обычным регистром, при желании — со значком своего цвета слева
 * и ссылкой справа («Все», «Сбросить»), как «Popular Meals · See All» в образцах.
 */
export function SectionTitle({
  children,
  icon,
  tint = 'teal',
  action,
}: {
  children: ReactNode;
  icon?: IconName;
  tint?: Tint;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.sectionRow}>
      {icon ? <IconBadge icon={icon} tint={tint} /> : null}
      <ThemedText variant="headline" style={styles.flex} accessibilityRole="header">
        {children}
      </ThemedText>
      {action ? (
        <Pressable onPress={action.onPress} hitSlop={spacing.sm} accessibilityRole="button" style={styles.sectionAction}>
          <ThemedText variant="subhead" tone="accent" style={styles.bold}>
            {action.label}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const FLOAT = css.keyframes({
  from: { transform: [{ translateY: 0 }] },
  to: { transform: [{ translateY: -5 }] },
});

const floatStyles = css.create({
  float: {
    animationName: FLOAT,
    animationDuration: 1800,
    animationIterationCount: 'infinite',
    animationDirection: 'alternate',
    animationTimingFunction: 'ease-in-out',
  },
  paused: { animationPlayState: 'paused' },
});

/**
 * Значок пустого экрана: пастельный круг, который еле заметно «дышит» вверх-вниз. Пустой
 * экран видят редко — здесь можно позволить себе характер. Петля встаёт на паузу, когда экран
 * не в фокусе, и не запускается при «Уменьшении движения».
 */
function FloatingIcon({ icon }: { icon: IconName }) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const palette = usePalette();
  return (
    <Animated.View
      style={[styles.floatIcon, !reduced && floatStyles.float, !reduced && !focused && floatStyles.paused]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <HeroGradient circles={false} />
      <Ionicons name={icon} size={32} color={palette.accentInk} />
    </Animated.View>
  );
}

export function CenteredState({
  icon,
  title,
  text,
  children,
  fill = true,
}: {
  icon?: IconName;
  title?: string;
  text?: string;
  children?: ReactNode;
  /** false — внутри списка: блок не растягивается на весь экран, а стоит под заголовком списка */
  fill?: boolean;
}) {
  const palette = usePalette();
  return (
    <View style={[styles.centered, fill ? [styles.fill, { backgroundColor: palette.background }] : styles.inline]}>
      {icon ? <FloatingIcon icon={icon} /> : null}
      {title || text ? (
        <View style={styles.centeredText}>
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
        </View>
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
  fill,
}: {
  icon?: IconName;
  title: string;
  text?: string;
  action?: { title: string; onPress: () => void };
  fill?: boolean;
}) {
  return (
    <CenteredState icon={icon} title={title} text={text} fill={fill}>
      {action ? <Button title={action.title} variant="secondary" size="sm" onPress={action.onPress} /> : null}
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

/**
 * Переключатель из нескольких вариантов.
 * `overlay` — поверх камеры: тёмная подложка в обеих темах. `surface` — внутри карточки:
 * дорожка-«таблетка», выбранный вариант залит фирменным зелёным, как Day / Week в образце.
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
    <View style={[styles.segmented, surface && { backgroundColor: palette.surfaceAlt }]} accessibilityRole="tablist">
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
              active && (surface ? { backgroundColor: palette.accent } : styles.segmentActive),
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.6}
              style={[
                styles.segmentText,
                active && styles.segmentTextActive,
                surface && { color: active ? palette.onAccent : palette.muted },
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
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.xl,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonSmall: { minHeight: TOUCH_TARGET, paddingHorizontal: spacing.lg, borderRadius: radius.md },
  disabled: { opacity: 0.45 },
  card: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  badge: { alignItems: 'center', justifyContent: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionAction: { minHeight: 32, justifyContent: 'center' },
  bold: { fontWeight: '700' },
  flex: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  fill: { flex: 1 },
  inline: { paddingVertical: spacing.xxl },
  centeredText: { gap: spacing.xs, maxWidth: 320 },
  center: { textAlign: 'center' },
  floatIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  // Переключатель поверх камеры — тёмная полупрозрачная подложка в обеих темах.
  segmented: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.pill, padding: 4 },
  segment: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.pill },
  segmentActive: { backgroundColor: '#FFFFFF' },
  // Внутри карточки варианты делят дорожку поровну.
  segmentSurface: { flex: 1, alignItems: 'center', minHeight: 40, justifyContent: 'center' },
  segmentText: { ...typography.subhead, color: '#FFFFFF', fontWeight: '600' },
  segmentTextActive: { color: '#13201B' },
});
