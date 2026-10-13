import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motion, radius, shadows, spacing, usePalette } from '@/theme';

import { HeroGradient } from './gradient';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';
import type { IconName } from './ui';

const TITLE_ENTER = FadeInDown.duration(motion.slow).easing(motion.easing);

/**
 * Шапка вкладки в «свежем» мире: пастельный градиент «мята → персик» под статус-баром, крупный
 * тёмный заголовок, подпись и место для поля поиска, плиток или кнопки. Заменяет системную шапку —
 * поэтому у вкладки `headerShown: false`, а отступ сверху — по безопасной зоне. Низ скруглён:
 * шапка лежит на фоне экрана отдельным листом, как в образцах.
 * Заголовок мягко поднимается при первом показе вкладки — один раз, не при каждом переключении.
 */
export function ScreenHero({
  title,
  subtitle,
  heading,
  right,
  children,
}: {
  title?: string;
  subtitle?: string;
  /** Своя «голова» вместо заголовка — логотип AINA на «Главной». */
  heading?: ReactNode;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + spacing.md }]}>
      <HeroGradient />
      <Animated.View entering={TITLE_ENTER} style={styles.row}>
        <View style={styles.titles}>
          {heading ?? (
            <ThemedText variant="title1" accessibilityRole="header" numberOfLines={2}>
              {title}
            </ThemedText>
          )}
          {subtitle ? (
            <ThemedText variant="subhead" tone="muted">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {right}
      </Animated.View>
      {children}
    </View>
  );
}

/**
 * Круглая кнопка на пастельной шапке: «стеклянная» подложка, значок цвета текста.
 * Для действий шапки — «новый разговор», «сбросить фильтры».
 */
export function HeroIconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={spacing.sm}
      scaleTo={0.92}
      style={[styles.iconButton, shadows.card, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
    >
      <Ionicons name={icon} size={22} color={palette.text} />
    </PressableScale>
  );
}

/**
 * Цифра в шапке: «стеклянная» плитка поверх пастели — значок, число и подпись. Подпись — существительное
 * («История», «Избранное»), поэтому число не надо согласовывать по падежам ни на одном из трёх языков.
 */
export function HeroStat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  const palette = usePalette();
  return (
    <View
      style={[styles.stat, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Ionicons name={icon} size={16} color={palette.accentInk} />
      <ThemedText variant="title2" maxFontSizeMultiplier={1.3}>
        {value}
      </ThemedText>
      <ThemedText variant="caption" tone="muted" numberOfLines={1}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  stat: {
    flex: 1,
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  titles: { flex: 1, gap: spacing.xs },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
