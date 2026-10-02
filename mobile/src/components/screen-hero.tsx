import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { type ReactNode, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HERO_INK, motion, radius, spacing } from '@/theme';

import { HeroGradient } from './gradient';
import { ThemedText } from './themed-text';
import type { IconName } from './ui';

const TITLE_ENTER = FadeInDown.duration(motion.slow).easing(motion.easing);

/**
 * Светлый текст статус-бара, пока экран в фокусе: шапка и камера тёмные в обеих темах.
 * Уходя с экрана, возвращаем «авто» — тёмный текст в светлой теме.
 */
export function useLightStatusBar() {
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light', true);
      return () => setStatusBarStyle('auto', true);
    }, []),
  );
}

/**
 * Шапка вкладки в мире реестра: градиент от глубокого синего к бирюзе под статус-баром,
 * крупный белый заголовок, подпись и место для поля поиска или кнопки. Заменяет системную
 * шапку — поэтому у вкладки `headerShown: false`, а отступ сверху — по безопасной зоне.
 * Заголовок мягко поднимается при первом показе вкладки — один раз, не при каждом переключении.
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
  useLightStatusBar();
  return (
    <View style={[styles.hero, { paddingTop: insets.top + spacing.md }]}>
      <HeroGradient />
      <Animated.View entering={TITLE_ENTER} style={styles.row}>
        <View style={styles.titles}>
          <ThemedText variant="largeTitle" color={HERO_INK.text} accessibilityRole="header" numberOfLines={1}>
            {title}
          </ThemedText>
          {subtitle ? (
            <ThemedText variant="subhead" color={HERO_INK.muted}>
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
 * Цифра в шапке: «стеклянная» плитка поверх градиента — значок, число и подпись. Подпись — существительное
 * («История», «Избранное»), поэтому число не надо согласовывать по падежам ни на одном из трёх языков.
 */
export function HeroStat({ icon, value, label }: { icon: IconName; value: number; label: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Ionicons name={icon} size={16} color={HERO_INK.muted} />
      <ThemedText variant="title2" color={HERO_INK.text} maxFontSizeMultiplier={1.3}>
        {value}
      </ThemedText>
      <ThemedText variant="caption" color={HERO_INK.muted} numberOfLines={1}>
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
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: HERO_INK.glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HERO_INK.glassBorder,
  },
  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  titles: { flex: 1, gap: spacing.xs },
});
