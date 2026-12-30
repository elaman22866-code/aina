import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { fontFor, radius, shadows, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { HeroGradient } from './gradient';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';
import type { IconName } from './ui';

/**
 * Верх вкладки: светлая мята растворяется в фоне, крупный заголовок и подпись. Заменяет системную шапку —
 * поэтому у вкладки `headerShown: false`, а отступ сверху — по безопасной зоне. Заголовок появляется сразу,
 * без «выплывания»: вкладки переключают десятки раз в день.
 */
export function ScreenHero({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + spacing.md }]}>
      <HeroGradient />
      <View style={styles.row}>
        <View style={styles.titles}>
          <ThemedText variant="title1" accessibilityRole="header" numberOfLines={2}>
            {title}
          </ThemedText>
          {subtitle ? (
            <ThemedText variant="subhead" tone="muted">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

/** Стрелка «назад». Экран открыли по ссылке — возвращаться некуда, ведём на «Главную». */
export function BackButton({ color }: { color?: string }) {
  const t = useT();
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={t('back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      scaleTo={0.9}
      style={styles.plainButton}
    >
      <Icon name="arrowBack" size={24} color={color ?? palette.text} />
    </PressableScale>
  );
}

/** Кнопка в шапке раздела: только значок, без подложки. */
export function HeaderButton({ icon, label, onPress, color }: { icon: IconName; label: string; onPress: () => void; color?: string }) {
  const palette = usePalette();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress} scaleTo={0.9} style={styles.plainButton}>
      <Icon name={icon} size={24} color={color ?? palette.text} />
    </PressableScale>
  );
}

/**
 * Шапка экрана поверх вкладок (товар, HALAL, Care, реестр, помощник): стрелка «назад», название по центру
 * и действия справа. Одна на все такие экраны; системной шапки у них нет (`headerShown: false`).
 */
export function ScreenHeader({ title, right }: { title: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + spacing.xs }]}>
      <HeroGradient />
      <BackButton />
      <ThemedText variant="headline" accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.headerTitle}>
        {title}
      </ThemedText>
      {/* Правое место занято всегда — чтобы название стояло по центру. */}
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

/** Круглая белая кнопка рядом с крупным заголовком — «новый разговор», «сбросить фильтры». */
export function HeroIconButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={spacing.sm}
      scaleTo={0.92}
      style={[styles.iconButton, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <Icon name={icon} size={22} color={palette.text} />
    </PressableScale>
  );
}

/**
 * Цифра в шапке профиля: значок, число и подпись. Подпись — существительное («История», «Избранное»),
 * поэтому число не надо согласовывать по падежам ни на одном из трёх языков.
 */
export function HeroStat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  const palette = usePalette();
  return (
    <View
      style={[styles.stat, { backgroundColor: palette.surface, borderColor: palette.border }]}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Icon name={icon} size={16} color={palette.accentInk} />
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
    borderWidth: StyleSheet.hairlineWidth,
  },
  hero: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  titles: { flex: 1, gap: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, paddingBottom: spacing.xs },
  headerTitle: { flex: 1, textAlign: 'center', ...fontFor('700') },
  headerRight: { minWidth: TOUCH_TARGET, flexDirection: 'row', justifyContent: 'flex-end' },
  plainButton: { width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  iconButton: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
