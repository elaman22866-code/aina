import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { MonthDelta, RegistryKpis } from '@/lib/registry';
import { mixColors, radius, spacing } from '@/theme';

import { dashStyles, DeltaBadge, signedPercent, VerticalGradient } from './parts';
import { useDash } from './use-dash';

/**
 * Пять карточек итогов. Изменение к 2025 году (в среднем за месяц) — только при «Все годы»:
 * при выбранном годе сравнивать не с чем. Долгое нажатие на изменение показывает средние.
 */
export const KpiGrid = memo(function KpiGrid({
  kpi,
  deltas,
  onDetails,
}: {
  kpi: RegistryKpis;
  deltas: { records: MonthDelta | null; dangerous: MonthDelta | null } | null;
  onDetails: (text: string) => void;
}) {
  const { t, fmt, fmt1, colors } = useDash();
  const percent = kpi.records ? ((kpi.unknownProducer / kpi.records) * 100).toFixed(0) : '0';
  const delta = (d: MonthDelta | null | undefined) =>
    d ? (
      <DeltaBadge
        change={d.change}
        text={t('registryDelta', { change: signedPercent(d.change) })}
        onLongPress={() => onDetails(t('registryDeltaDetails', { before: fmt1(d.before), after: fmt1(d.after) }))}
      />
    ) : null;

  const cards = [
    { label: t('registryKpiRecords'), value: kpi.records, hint: null, extra: delta(deltas?.records) },
    { label: t('registryKpiProducers'), value: kpi.producers, hint: t('registryKpiProducersHint') },
    { label: t('registryKpiRepeat'), value: kpi.repeatOffenders, hint: t('registryKpiRepeatHint') },
    { label: t('registryKpiUnknown'), value: kpi.unknownProducer, hint: t('registryKpiUnknownHint', { percent }) },
    {
      label: t('registryKpiDanger'),
      value: kpi.dangerous,
      hint: t('registryKpiDangerHint', {
        fake: fmt(kpi.violations.fake),
        safety: fmt(kpi.violations.safety),
        micro: fmt(kpi.violations.micro),
      }),
      extra: delta(deltas?.dangerous),
      danger: true,
    },
  ];

  return (
    <View style={styles.grid}>
      {cards.map((card, i) => {
        const color = colors.kpi[i];
        return (
          <View
            key={card.label}
            style={[
              styles.card,
              card.danger && styles.wide,
              { borderColor: card.danger ? color : colors.line, borderTopColor: color, backgroundColor: colors.surface },
            ]}
          >
            <VerticalGradient from={mixColors(color, colors.surface, card.danger ? 0.16 : 0.12)} to={colors.surface} stop={0.75} />
            <ThemedText variant="caption" color={card.danger ? colors.danger : colors.muted} style={dashStyles.upper}>
              {card.label}
            </ThemedText>
            <ThemedText variant="title1" color={card.danger ? colors.danger : color} style={[dashStyles.mono, dashStyles.semibold]}>
              {fmt(card.value)}
            </ThemedText>
            {card.hint ? (
              <ThemedText variant="footnote" color={colors.textAlt}>
                {card.hint}
              </ThemedText>
            ) : null}
            {card.extra}
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  card: {
    flexBasis: '45%',
    flexGrow: 1,
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderTopWidth: 4,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  wide: { flexBasis: '100%' },
});
