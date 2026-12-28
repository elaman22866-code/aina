import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { radius, shadows, spacing, usePalette, useTints } from '@/theme';

import { Icon } from './icon';
import { HeroGradient } from './gradient';
import { Illustration, type IllustrationName } from './illustration';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';
import type { IconName } from './ui';

/**
 * Шапка вкладки в «свежем» мире: пастельный градиент «мята → персик» под статус-баром, крупный
 * тёмный заголовок, подпись и место для поля поиска, плиток или кнопки. Заменяет системную шапку —
 * поэтому у вкладки `headerShown: false`, а отступ сверху — по безопасной зоне. Низ скруглён:
 * шапка лежит на фоне экрана отдельным листом, как в образцах.
 * Заголовок появляется сразу, без «выплывания»: вкладки переключают десятки раз в день, а движение
 * в AINA бережём для «печати вердикта».
 */
export function ScreenHero({
  title,
  subtitle,
  heading,
  left,
  right,
  from,
  children,
}: {
  title?: string;
  subtitle?: string;
  /** Своя «голова» вместо заголовка — логотип AINA на «Главной». */
  heading?: ReactNode;
  /** Слева от заголовка — кнопка «назад» у разделов. */
  left?: ReactNode;
  right?: ReactNode;
  /** Начало градиента вместо мятного — оттенок раздела. */
  from?: string;
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + spacing.md }]}>
      <HeroGradient from={from} />
      <View style={styles.row}>
        {left}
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
      </View>
      {children}
    </View>
  );
}

/**
 * Шапка раздела, который открывается поверх вкладок (Care, HALAL, Alert): та же пастель, что у вкладок,
 * с кнопкой «назад» и рисунком раздела. Системной шапки у такого экрана нет (`headerShown: false`).
 * Стоит над прокруткой, поэтому короткая: пояснение раздела — первым абзацем в самой прокрутке.
 * Оттенок начала градиента свой: Care — бежевый, как его плитка на «Главной», Alert — голубой.
 */
export function SectionHero({
  title,
  subtitle,
  art,
  icon,
  tone = 'mint',
}: {
  title: string;
  subtitle: string;
  art?: IllustrationName;
  /** Значок, если рисунка раздела нет */
  icon?: IconName;
  tone?: 'mint' | 'beige' | 'blue';
}) {
  const t = useT();
  const palette = usePalette();
  const tints = useTints();
  const from = tone === 'beige' ? palette.beige : tone === 'blue' ? tints.blue.soft : undefined;
  // Раздел открыли по ссылке — возвращаться некуда, ведём на «Главную».
  const back = () => (router.canGoBack() ? router.back() : router.replace('/search'));
  return (
    <ScreenHero
      title={title}
      subtitle={subtitle}
      from={from}
      left={<HeroIconButton icon="chevron-back" label={t('back')} onPress={back} />}
      right={
        art ? (
          <Illustration name={art} size={56} />
        ) : icon ? (
          <View style={[styles.sectionIcon, { backgroundColor: palette.glass }]}>
            <Icon name={icon} size={26} color={palette.accentInk} />
          </View>
        ) : null
      }
    />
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
      <Icon name={icon} size={22} color={palette.text} />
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
  sectionIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
