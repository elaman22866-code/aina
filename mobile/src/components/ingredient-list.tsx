import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RiskDot } from '@/components/score-badge';
import { useT } from '@/i18n';
import type { Ingredient } from '@/lib/types';
import { RISK_COLORS, spacing, usePalette } from '@/theme';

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

  const title = item.match?.kind === 'additive' ? `${item.match.key} · ${item.match.name}` : (item.match?.name ?? item.name);

  return (
    <View>
      <Pressable
        onPress={openable ? press : undefined}
        style={[styles.row, { borderBottomColor: palette.border }]}
        accessibilityRole={openable ? 'button' : undefined}
        accessibilityState={onSelect || !expandable ? undefined : { expanded: open }}
      >
        <View style={styles.dot}>{risk ? <RiskDot risk={risk} /> : null}</View>
        <View style={styles.body}>
          <Text style={[styles.title, { color: palette.text }, !item.match && styles.unknown]}>
            {capitalize(title)}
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
          <Text style={{ color: palette.muted }}>{onSelect ? '›' : open ? '−' : '+'}</Text>
        ) : null}
      </Pressable>
      {item.children.length ? <IngredientList items={item.children} depth={depth + 1} onSelect={onSelect} /> : null}
    </View>
  );
}

function capitalize(value: string) {
  return value ? value[0].toLocaleUpperCase() + value.slice(1) : value;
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
  body: { flex: 1, gap: 2 },
  title: { fontSize: 16 },
  unknown: { fontStyle: 'italic' },
  sub: { fontSize: 13 },
  explanation: { fontSize: 14, lineHeight: 20, marginTop: spacing.sm, paddingLeft: spacing.md, borderLeftWidth: 3 },
});
