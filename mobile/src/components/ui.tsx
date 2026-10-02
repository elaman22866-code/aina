import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import Animated, { css, useReducedMotion } from 'react-native-reanimated';

import {
  HERO_INK,
  type Palette,
  radius,
  shadows,
  spacing,
  type Tint,
  TOUCH_TARGET,
  typography,
  usePalette,
  useTints,
} from '@/theme';

import { HeroGradient } from './gradient';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * `onHero` и `onHeroGhost` — для кнопок поверх градиента (экран приветствия): белая кнопка
 * с фирменным текстом и полупрозрачная «стеклянная» с белым.
 */
type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'onHero' | 'onHeroGhost';
type ButtonSize = 'md' | 'sm';

function buttonLook(variant: ButtonVariant, palette: Palette) {
  switch (variant) {
    case 'primary':
      return { background: palette.accent, border: palette.accent, color: palette.onAccent };
    case 'danger':
      return { background: palette.danger, border: palette.danger, color: palette.onAccent };
    case 'secondary':
      return { background: 'transparent', border: palette.accent, color: palette.accent };
    case 'onHero':
      return { background: '#FFFFFF', border: '#FFFFFF', color: HERO_INK.button };
    case 'onHeroGhost':
      return { background: HERO_INK.glass, border: HERO_INK.glassBorder, color: HERO_INK.text };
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
            style={[small ? typography.subhead : typography.headline, { color: look.color, fontWeight: '600' }]}
          >
            {title}
          </Text>
        </>
      )}
    </PressableScale>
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

/** Значок раздела в мягкой цветной подложке: подсказывает, где ты, и красит экран без шума. */
export function IconBadge({ icon, tint, size = 26 }: { icon: IconName; tint: Tint; size?: number }) {
  const tints = useTints();
  return (
    <View
      style={[styles.badge, { width: size, height: size, backgroundColor: tints[tint].soft }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Ionicons name={icon} size={Math.round(size * 0.58)} color={tints[tint].ink} />
    </View>
  );
}

/** Подпись раздела: заглавными, при желании — со значком своего цвета слева. */
export function SectionTitle({ children, icon, tint = 'teal' }: { children: ReactNode; icon?: IconName; tint?: Tint }) {
  if (!icon) {
    return (
      <ThemedText variant="section" tone="muted">
        {children}
      </ThemedText>
    );
  }
  return (
    <View style={styles.sectionRow}>
      <IconBadge icon={icon} tint={tint} />
      <ThemedText variant="section" tone="muted" style={styles.flex}>
        {children}
      </ThemedText>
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
 * Значок пустого экрана: градиентный круг, который еле заметно «дышит» вверх-вниз. Пустой
 * экран видят редко — здесь можно позволить себе характер. Петля встаёт на паузу, когда экран
 * не в фокусе, и не запускается при «Уменьшении движения».
 */
function FloatingIcon({ icon }: { icon: IconName }) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  return (
    <Animated.View
      style={[styles.floatIcon, !reduced && floatStyles.float, !reduced && !focused && floatStyles.paused]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <HeroGradient circles={false} />
      <Ionicons name={icon} size={30} color="#FFFFFF" />
    </Animated.View>
  );
}

export function CenteredState({
  icon,
  title,
  text,
  children,
}: {
  icon?: IconName;
  title?: string;
  text?: string;
  children?: ReactNode;
}) {
  const palette = usePalette();
  return (
    <View style={[styles.centered, { backgroundColor: palette.background }]}>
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
}: {
  icon?: IconName;
  title: string;
  text?: string;
  action?: { title: string; onPress: () => void };
}) {
  return (
    <CenteredState icon={icon} title={title} text={text}>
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
                surface && { color: active ? palette.accent : palette.muted },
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
  disabled: { opacity: 0.45 },
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg, gap: spacing.md },
  badge: { borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  centeredText: { gap: spacing.xs, maxWidth: 320 },
  center: { textAlign: 'center' },
  floatIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  // Переключатель поверх камеры — тёмная полупрозрачная подложка в обеих темах.
  segmented: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: radius.lg, padding: 4 },
  segment: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderRadius: radius.lg },
  segmentActive: { backgroundColor: '#FFFFFF' },
  // Внутри карточки варианты делят дорожку поровну, как системный переключатель.
  segmentSurface: { flex: 1, alignItems: 'center', borderRadius: radius.sm },
  segmentText: { ...typography.subhead, color: '#FFFFFF', fontWeight: '600' },
  segmentTextActive: { color: '#13201B' },
});
