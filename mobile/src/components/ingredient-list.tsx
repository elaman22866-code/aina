import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RiskDot } from '@/components/score-badge';
import type { Risk } from '@/constants';
import { type Messages, useT } from '@/i18n';
import { ingredientTitle, riskCounts } from '@/lib/ingredient-summary';
import type { Ingredient } from '@/lib/types';
import { fontFor, RISK_COLORS, spacing, usePalette } from '@/theme';

import { Icon } from './icon';
import { ThemedText } from './themed-text';

const LEGEND: { risk: Risk; label: keyof Messages }[] = [
  { risk: 'red', label: 'legendRed' },
  { risk: 'yellow', label: 'legendYellow' },
  { risk: 'green', label: 'legendGreen' },
  { risk: 'unknown', label: 'legendUnknown' },
];

/**
 * Легенда над списком: что значит цвет точки и сколько таких строк. Без неё точки — единственный
 * носитель смысла, а цвет никогда не должен быть единственным (см. src/theme/colors.ts).
 */
export function RiskLegend({ items }: { items: Ingredient[] }) {
  const t = useT();
  const palette = usePalette();
  const counts = riskCounts(items);
  const shown = LEGEND.filter((entry) => counts[entry.risk] > 0);
  if (!shown.length) return null;

  return (
    <View style={styles.legend}>
      {shown.map(({ risk, label }) => (
        <View key={risk} style={styles.legendItem}>
          <RiskDot risk={risk} size={10} />
          <ThemedText variant="footnote" tone="muted">
            {`${t(label)} `}
            <Text style={[styles.legendCount, { color: palette.text }]}>{counts[risk]}</Text>
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

/**
 * Дерево ингредиентов с цветовой разметкой.
 *
 * С `onSelect` нажатие на узнанный ингредиент открывает лист с подробностями —
 * так устроена карточка товара. Без `onSelect` красные и жёлтые раскрываются на месте:
 * это нужно для предпросмотра сфотографированного состава, где листа нет.
 */
export function IngredientList({
  items,
  depth = 0,
  onSelect,
}: {
  items: Ingredient[];
  depth?: number;
  onSelect?: (item: Ingredient) => void;
}) {
  return (
    <View style={depth ? styles.nested : undefined}>
      {items.map((item, index) => (
        <IngredientRow key={`${depth}-${index}-${item.text}`} item={item} depth={depth} onSelect={onSelect} />
      ))}
    </View>
  );
}

function IngredientRow({
  item,
  depth,
  onSelect,
}: {
  item: Ingredient;
  depth: number;
  onSelect?: (item: Ingredient) => void;
}) {
  const t = useT();
  const palette = usePalette();
  const risk = item.risk;
  const expandable = !!item.match?.explanation && (risk === 'red' || risk === 'yellow');
  const openable = onSelect ? !!item.match : expandable;
  const [open, setOpen] = useState(!onSelect && risk === 'red');
  const press = onSelect ? () => onSelect(item) : () => setOpen((v) => !v);

  return (
    <View>
      <Pressable
        onPress={openable ? press : undefined}
        style={({ pressed }) => [
          styles.row,
          { borderBottomColor: palette.border },
          pressed && openable && { backgroundColor: palette.surfaceAlt },
        ]}
        accessibilityRole={openable ? 'button' : undefined}
        accessibilityState={onSelect || !expandable ? undefined : { expanded: open }}
      >
        <View style={styles.dot}>{risk ? <RiskDot risk={risk} /> : null}</View>
        <View style={styles.body}>
          <Text style={[styles.title, { color: palette.text }, !item.match && styles.unknown]}>
            {ingredientTitle(item)}
            {item.percent != null ? <Text style={{ color: palette.muted }}>{`  ${item.percent}%`}</Text> : null}
          </Text>
          {item.match && normalized(item.match.name) !== normalized(item.name) ? (
            <Text style={[styles.sub, { color: palette.muted }]}>{item.text}</Text>
          ) : null}
          {!item.match && !item.children.length ? (
            <Text style={[styles.sub, { color: palette.muted }]}>{t('notRecognized')}</Text>
          ) : null}
          {item.match?.method === 'fuzzy' && item.match.confidence != null ? (
            <Text style={[styles.sub, { color: palette.muted }]}>≈ {Math.round(item.match.confidence * 100)}%</Text>
          ) : null}
          {expandable && open ? (
            <Text style={[styles.explanation, { color: palette.text, borderLeftColor: RISK_COLORS[risk].fill }]}>
              {item.match?.explanation}
            </Text>
          ) : null}
        </View>
        {openable ? (
          <Icon
            name={onSelect ? 'chevron-forward' : open ? 'remove' : 'add'}
            size={18}
            color={palette.muted}
            style={styles.chevron}
          />
        ) : null}
      </Pressable>
      {item.children.length ? <IngredientList items={item.children} depth={depth + 1} onSelect={onSelect} /> : null}
    </View>
  );
}

function normalized(value: string) {
  return value.toLocaleLowerCase().replace(/ё/g, 'е').trim();
}

const styles = StyleSheet.create({
  nested: { paddingLeft: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 12, paddingTop: 5 },
  chevron: { marginTop: 1 },
  body: { flex: 1, gap: 2 },
  title: { fontSize: 16, ...fontFor('400') },
  unknown: { fontStyle: 'italic' },
  sub: { fontSize: 13, ...fontFor('400') },
  explanation: { fontSize: 14, lineHeight: 20, marginTop: spacing.sm, paddingLeft: spacing.md, borderLeftWidth: 3, ...fontFor('400') },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  legendCount: { fontVariant: ['tabular-nums'], ...fontFor('600') },
});
