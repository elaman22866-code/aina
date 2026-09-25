import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useT } from '@/i18n';
import { NOVA_COLORS, NUTRISCORE_COLORS, radius, spacing, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/** Короткая подпись-«таблетка»: «Халал», «Продаётся в Казахстане», «Из каталога». */
export function Pill({
  label,
  fill,
  onFill,
  style,
}: {
  label: string;
  fill?: string;
  onFill?: string;
  style?: ViewStyle;
}) {
  const palette = usePalette();
  const background = fill ?? palette.surfaceAlt;
  return (
    <View style={[styles.pill, { backgroundColor: background, borderColor: fill ?? palette.border }, style]}>
      <ThemedText variant="footnote" color={onFill ?? palette.text} numberOfLines={1}>
        {label}
      </ThemedText>
    </View>
  );
}

/**
 * Nutri-Score: буква A…E. Показываем только когда значение есть — в каталоге оно
 * всего у 566 товаров из 13 018, и пустая плашка «не рассчитан» на каждой карточке
 * была бы шумом. Об отсутствии говорим отдельной строкой в разделе «Здоровье».
 */
export function NutriScoreBadge({ grade }: { grade: string | null }) {
  const t = useT();
  const letter = grade?.trim().toLowerCase();
  const colors = letter ? NUTRISCORE_COLORS[letter] : undefined;
  if (!letter || !colors) return null;
  return (
    <View
      style={[styles.grade, { backgroundColor: colors.fill }]}
      accessibilityRole="image"
      accessibilityLabel={t('nutriscoreLabel', { grade: letter.toUpperCase() })}
    >
      <ThemedText variant="title3" color={colors.onFill}>
        {letter.toUpperCase()}
      </ThemedText>
    </View>
  );
}

/** NOVA: степень переработки, 1 — необработанное, 4 — ультрапереработанное. */
export function NovaBadge({ group }: { group: number | null }) {
  const t = useT();
  const colors = group ? NOVA_COLORS[group] : undefined;
  if (!group || !colors) return null;
  return (
    <View
      style={[styles.grade, { backgroundColor: colors.fill }]}
      accessibilityRole="image"
      accessibilityLabel={t('novaLabel', { group })}
    >
      <ThemedText variant="title3" color={colors.onFill}>
        {group}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    alignSelf: 'flex-start',
  },
  grade: { minWidth: 36, minHeight: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
