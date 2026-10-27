import { StyleSheet, View } from 'react-native';

import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import type { Nutriments } from '@/lib/types';
import { fontFor, spacing, useMacroColors, usePalette, useTints } from '@/theme';

import { ThemedText } from './themed-text';

type Tile = { key: 'energyKcal' | 'proteins' | 'fat' | 'carbohydrates'; label: keyof Messages; unit: 'kcal' | 'g' };

const TILES: Tile[] = [
  { key: 'energyKcal', label: 'nutrientEnergy', unit: 'kcal' },
  { key: 'proteins', label: 'nutrientProteins', unit: 'g' },
  { key: 'fat', label: 'nutrientFat', unit: 'g' },
  { key: 'carbohydrates', label: 'nutrientCarbohydrates', unit: 'g' },
];

/**
 * КБЖУ на 100 г — одна строка цифр, как на этикетке: четыре столбца, разделённые волосяными линиями,
 * без отдельной карточки на каждую цифру (четыре одинаковые коробки спорили бы с плашкой вердикта ниже).
 * Цифра крупно, единица и название мельче; точка у названия — тот же цвет вещества, что в пончике
 * «Откуда калории». Нет ни одной цифры — строки нет; нет одной — прочерк.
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
      <View style={[styles.row, { borderColor: palette.border }]}>
        {TILES.map((tile, index) => {
          const amount = nutriments[tile.key];
          const value = amount == null ? '—' : formatNumber(amount, profile.lang);
          const unit = t(tile.unit === 'kcal' ? 'unitKcal' : 'unitGram');
          // Калории — как «420 Calories» в образце: число и под ним «ккал». Слово «Калорийность»
          // в плитку шириной в четверть экрана не помещается; полностью его слышит диктор.
          const energy = tile.unit === 'kcal';
          return (
            <View
              key={tile.key}
              style={[styles.cell, index === 0 ? styles.first : { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: palette.border }]}
              accessible
              accessibilityLabel={`${t(tile.label)}: ${value} ${amount == null ? '' : unit}`}
            >
              <ThemedText variant="title2" style={styles.value} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3}>
                {value}
                {amount == null || energy ? '' : <ThemedText variant="footnote" tone="muted">{` ${unit}`}</ThemedText>}
              </ThemedText>
              <View style={styles.label}>
                <View style={[styles.dot, { backgroundColor: accent(tile.key) }]} />
                <ThemedText variant="caption" tone="muted" numberOfLines={1} maxFontSizeMultiplier={1.3}>
                  {energy ? unit : t(tile.label)}
                </ThemedText>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.sm },
  // Линии сверху и снизу — «строка этикетки»: группирует цифры без коробки.
  row: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: spacing.md,
  },
  cell: { flex: 1, gap: 2, paddingHorizontal: spacing.sm, alignItems: 'flex-start' },
  // Первая цифра — по левому краю названия товара, без отступа.
  first: { paddingLeft: 0 },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dot: { width: 7, height: 7, borderRadius: 4 },
  value: { fontVariant: ['tabular-nums'], ...fontFor('800', 'display') },
});
