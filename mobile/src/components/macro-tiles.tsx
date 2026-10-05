import { StyleSheet, View } from 'react-native';

import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import type { Nutriments } from '@/lib/types';
import { radius, shadows, spacing, useMacroColors, usePalette, useTints } from '@/theme';

import { ThemedText } from './themed-text';

type Tile = { key: 'energyKcal' | 'proteins' | 'fat' | 'carbohydrates'; label: keyof Messages; unit: 'kcal' | 'g' };

const TILES: Tile[] = [
  { key: 'energyKcal', label: 'nutrientEnergy', unit: 'kcal' },
  { key: 'proteins', label: 'nutrientProteins', unit: 'g' },
  { key: 'fat', label: 'nutrientFat', unit: 'g' },
  { key: 'carbohydrates', label: 'nutrientCarbohydrates', unit: 'g' },
];

/**
 * КБЖУ на 100 г четырьмя плитками под названием товара — как «420 Calories · 35g Protein · 18g Carbs ·
 * 22g Fats» в образце. Цифра крупно, единица и название мельче; цветная метка сверху — тот же цвет
 * вещества, что в пончике «Откуда калории». Нет ни одной цифры — плиток нет; нет одной — прочерк.
 */
export function MacroTiles({ nutriments }: { nutriments: Nutriments | null | undefined }) {
  const t = useT();
  const palette = usePalette();
  const macro = useMacroColors();
  const tints = useTints();
  const { profile } = useProfile();
  if (!nutriments || TILES.every((tile) => nutriments[tile.key] == null)) return null;

  const accent = (key: Tile['key']) => (key === 'energyKcal' ? tints.violet.ink : macro[key]);

  return (
    <View style={styles.block}>
      <ThemedText variant="footnote" tone="muted">
        {t('macroTitle')}
      </ThemedText>
      <View style={styles.row}>
        {TILES.map((tile) => {
          const amount = nutriments[tile.key];
          const value = amount == null ? '—' : formatNumber(amount, profile.lang);
          const unit = t(tile.unit === 'kcal' ? 'unitKcal' : 'unitGram');
          // Калории — как «420 Calories» в образце: число и под ним «ккал». Слово «Калорийность»
          // в плитку шириной в четверть экрана не помещается; полностью его слышит диктор.
          const energy = tile.unit === 'kcal';
          return (
            <View
              key={tile.key}
              style={[styles.tile, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
              accessible
              accessibilityLabel={`${t(tile.label)}: ${value} ${amount == null ? '' : unit}`}
            >
              <View style={[styles.bar, { backgroundColor: accent(tile.key) }]} />
              <ThemedText variant="headline" style={styles.value} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
                {value}
                {amount == null || energy ? '' : <ThemedText variant="footnote" tone="muted">{` ${unit}`}</ThemedText>}
              </ThemedText>
              <ThemedText variant="caption" tone="muted" numberOfLines={1} maxFontSizeMultiplier={1.3}>
                {energy ? unit : t(tile.label)}
              </ThemedText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  tile: {
    flex: 1,
    gap: 2,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  // Метка цвета вещества сверху: связывает плитку с долей пончика на «Здоровье». Не полоса во всю
  // ширину — та требовала бы overflow: hidden, а он на iOS срезает тень карточки.
  bar: { width: 22, height: 4, borderRadius: 2, marginBottom: spacing.xs },
  value: { fontWeight: '800', fontVariant: ['tabular-nums'] },
});
