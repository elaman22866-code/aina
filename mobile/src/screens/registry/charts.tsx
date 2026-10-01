import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  categoriesChart,
  type CompareMode,
  countriesChart,
  label,
  producerName,
  producersChart,
  regionsChart,
  type RegistryFilters,
  type RegistryRecord,
  VIOLATIONS,
  type ViolationKey,
  violationsChart,
  yearComparison,
} from '@/lib/registry';
import { VIOLATION_TEXT } from '@/lib/registry-text';
import { mixColors, spacing, TOUCH_TARGET } from '@/theme';

import { dashStyles, DeltaBadge, EmptyNote, Panel, Segmented, signedPercent } from './parts';
import { useDash } from './use-dash';

type Segment = { value: number; color: string; name: string };
type Bar<K> = { key: K; label: string; valueText: string; segments: Segment[] };

/**
 * Горизонтальные полосы: подпись, полоса из частей, число. Нажатие включает фильтр
 * (выбранная полоса подсвечена), долгое нажатие показывает, из чего полоса состоит.
 */
function Bars<K extends string | number>({
  items,
  max,
  active,
  onPress,
  onDetails,
  empty,
}: {
  items: Bar<K>[];
  /** Длина полной полосы; по умолчанию — самая длинная из полос */
  max?: number;
  active: K | null;
  onPress?: (key: K) => void;
  onDetails: (text: string) => void;
  empty: string;
}) {
  const { fmt, colors } = useDash();
  if (!items.length) return <EmptyNote text={empty} />;
  const full = max ?? Math.max(1, ...items.map((b) => b.segments.reduce((s, x) => s + x.value, 0)));
  return (
    <View style={styles.bars}>
      {items.map((bar) => {
        const selected = active != null && bar.key === active;
        const parts = bar.segments.filter((s) => s.value > 0);
        const details = [bar.label, ...parts.map((s) => `${s.name}: ${fmt(s.value)}`)].join('\n');
        return (
          <Pressable
            key={bar.key}
            onPress={onPress ? () => onPress(bar.key) : undefined}
            onLongPress={() => onDetails(details)}
            accessibilityRole={onPress ? 'button' : undefined}
            accessibilityState={{ selected }}
            accessibilityLabel={`${bar.label}: ${bar.valueText}`}
            style={({ pressed }) => [
              styles.bar,
              selected && { backgroundColor: colors.goldSoft },
              pressed && !selected && { backgroundColor: colors.surfaceAlt },
            ]}
          >
            <ThemedText
              variant="caption"
              numberOfLines={2}
              color={selected ? colors.accentInk : colors.text}
              style={[styles.label, selected && dashStyles.heavy]}
            >
              {bar.label}
            </ThemedText>
            <View style={styles.track}>
              {parts.map((s, i) => (
                <View
                  key={s.name}
                  style={[
                    styles.part,
                    { width: `${(s.value / full) * 100}%`, backgroundColor: s.color },
                    i === 0 && styles.partFirst,
                    i === parts.length - 1 && styles.partLast,
                  ]}
                />
              ))}
            </View>
            <ThemedText variant="caption" color={colors.textAlt} style={[dashStyles.mono, styles.value]}>
              {bar.valueText}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

function Legend({ items }: { items: { color: string; text: string }[] }) {
  const { colors } = useDash();
  return (
    <View style={styles.legend}>
      {items.map((item) => (
        <View key={item.text} style={dashStyles.row}>
          <View style={[styles.swatch, { backgroundColor: item.color }]} />
          <ThemedText variant="caption" color={colors.textAlt}>
            {item.text}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

type Toggle = <K extends 'country' | 'category' | 'violation' | 'region' | 'producer'>(
  key: K,
  value: NonNullable<RegistryFilters[K]>,
) => void;

/** Пять графиков по выбранным записям и сравнение лет по категориям. */
export const ChartsSection = memo(function ChartsSection({
  rows,
  base,
  filters,
  compareMode,
  onCompareMode,
  onToggle,
  onDetails,
}: {
  rows: RegistryRecord[];
  base: RegistryRecord[];
  filters: RegistryFilters;
  compareMode: CompareMode;
  onCompareMode: (mode: CompareMode) => void;
  onToggle: Toggle;
  onDetails: (text: string) => void;
}) {
  const { t, fmt, fmt1, lang, colors } = useDash();
  const empty = t('registryNoRecords');
  const recordsWord = t('registrySegmentRecords');

  const charts = useMemo(
    () => ({
      violations: violationsChart(rows),
      regions: regionsChart(rows),
      producers: producersChart(rows),
      countries: countriesChart(rows),
      categories: categoriesChart(rows),
    }),
    [rows],
  );
  const comparison = useMemo(() => yearComparison(base, compareMode), [base, compareMode]);
  const violationColor = (key: ViolationKey) => colors.violations[VIOLATIONS.findIndex((v) => v.key === key)];

  return (
    <>
      <Panel title={t('registryViolationsTitle')} lead={t('registryViolationsLead')} mark={colors.violations[3]}>
        <Bars<ViolationKey>
          items={charts.violations.map((v) => ({
            key: v.key,
            label: t(VIOLATION_TEXT[v.key]),
            valueText: `${fmt(v.count)} · ${fmt1(v.share * 100)}%`,
            segments: [{ value: v.count, color: violationColor(v.key), name: recordsWord }],
          }))}
          active={filters.violation}
          onPress={(key) => onToggle('violation', key)}
          onDetails={onDetails}
          empty={empty}
        />
      </Panel>

      <Panel title={t('registryRegionsTitle')} lead={t('registryRegionsLead')} mark={colors.categories[8]}>
        <Bars<number>
          items={charts.regions.map((r) => ({
            key: r.id,
            label: label('regions', r.id, lang),
            valueText: fmt(r.total),
            segments: [
              { value: r.total - r.dangerous, color: colors.categories[8], name: t('registrySegmentOther') },
              { value: r.dangerous, color: colors.danger, name: t('registrySegmentDanger') },
            ],
          }))}
          active={filters.region}
          onPress={(id) => onToggle('region', id)}
          onDetails={onDetails}
          empty={empty}
        />
      </Panel>

      <Panel
        title={t('registryTopTitle')}
        lead={t('registryTopLead')}
        mark={colors.kpi[1]}
        tools={<Legend items={VIOLATIONS.map((v, i) => ({ color: colors.violations[i], text: t(VIOLATION_TEXT[v.key]) }))} />}
      >
        <Bars<number>
          items={charts.producers.items.map((p) => ({
            key: p.id,
            label: producerName(p.id),
            valueText: fmt(p.total),
            segments: VIOLATIONS.map((v, i) => ({
              value: p.violations[i],
              color: colors.violations[i],
              name: t(VIOLATION_TEXT[v.key]),
            })),
          }))}
          max={charts.producers.max}
          active={filters.producer}
          onPress={(id) => onToggle('producer', id)}
          onDetails={onDetails}
          empty={empty}
        />
      </Panel>

      <Panel title={t('registryCountriesTitle')} lead={t('registryCountriesLead')} mark={colors.categories[0]}>
        <Bars<number>
          items={charts.countries.map((c, i) => ({
            key: c.id,
            label: label('countries', c.id, lang),
            valueText: fmt(c.total),
            segments: [
              { value: c.total, color: mixColors(colors.categories[0], colors.categories[8], 1 - i * 0.05), name: recordsWord },
            ],
          }))}
          active={filters.country}
          onPress={(id) => onToggle('country', id)}
          onDetails={onDetails}
          empty={empty}
        />
      </Panel>

      <Panel title={t('registryCategoriesTitle')} mark={colors.categories[2]}>
        <Bars<number>
          items={charts.categories.map((c) => ({
            key: c.id,
            label: label('categories', c.id, lang),
            valueText: fmt(c.total),
            segments: [{ value: c.total, color: colors.categories[c.id % colors.categories.length], name: recordsWord }],
          }))}
          active={filters.category}
          onPress={(id) => onToggle('category', id)}
          onDetails={onDetails}
          empty={empty}
        />
      </Panel>

      <Panel
        title={t('registryCompareTitle')}
        lead={compareMode === 'month' ? t('registryCompareMonthLead') : t('registryCompareTotalLead')}
        mark={colors.gold}
        tools={
          <>
            <Legend
              items={[
                { color: colors.year2025, text: '2025' },
                { color: colors.year2026, text: '2026' },
              ]}
            />
            <Segmented<CompareMode>
              value={compareMode}
              onChange={onCompareMode}
              options={[
                { value: 'month', label: t('registryCompareMonth') },
                { value: 'total', label: t('registryCompareTotal') },
              ]}
            />
          </>
        }
      >
        <YearComparison items={comparison} mode={compareMode} />
      </Panel>
    </>
  );
});

/**
 * Сравнение лет по категориям. На телефоне подпись и числа — строкой над парой полос:
 * в три колонки, как в исходном дашборде, полосы стали бы слишком короткими.
 */
function YearComparison({ items, mode }: { items: ReturnType<typeof yearComparison>; mode: CompareMode }) {
  const { t, fmt, fmt1, lang, colors } = useDash();
  if (!items.length) return <EmptyNote text={t('registryNoRecords')} />;
  const format = mode === 'month' ? fmt1 : fmt;
  const max = Math.max(1e-9, ...items.flatMap((d) => [d.before, d.after]));
  return (
    <View style={styles.compare}>
      {items.map((d) => (
        <View key={d.id} style={styles.pair} accessible accessibilityLabel={`${label('categories', d.id, lang)}: 2025 — ${format(d.before)}, 2026 — ${format(d.after)}`}>
          <View style={dashStyles.row}>
            <ThemedText variant="caption" color={colors.text} style={dashStyles.flex} numberOfLines={2}>
              {label('categories', d.id, lang)}
            </ThemedText>
            <ThemedText variant="caption" color={colors.textAlt} style={dashStyles.mono}>
              {format(d.before)} → {format(d.after)}
            </ThemedText>
            {mode === 'month' && d.change != null ? <DeltaBadge change={d.change} text={`${signedPercent(d.change)}%`} /> : null}
          </View>
          <View style={styles.pairTrack}>
            <View style={[styles.pairBar, { width: `${(d.before / max) * 100}%`, backgroundColor: colors.year2025 }]} />
          </View>
          <View style={styles.pairTrack}>
            <View style={[styles.pairBar, { width: `${(d.after / max) * 100}%`, backgroundColor: colors.year2026 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { gap: 2 },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: TOUCH_TARGET - 12,
    paddingHorizontal: spacing.xs,
    marginHorizontal: -spacing.xs,
    borderRadius: 4,
  },
  label: { width: 116 },
  track: { flex: 1, flexDirection: 'row', gap: 2, height: 16, overflow: 'hidden' },
  part: { height: '100%' },
  partFirst: { borderTopLeftRadius: 4, borderBottomLeftRadius: 4 },
  partLast: { borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  value: { minWidth: 28, textAlign: 'right' },
  // Ширина ограничена: иначе в ряду кнопок панели легенда не переносится и уходит за край.
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, rowGap: spacing.xs, maxWidth: '100%', flexShrink: 1 },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  compare: { gap: spacing.md },
  pair: { gap: 2 },
  pairTrack: { height: 8 },
  pairBar: { height: '100%', borderTopRightRadius: 4, borderBottomRightRadius: 4 },
});
