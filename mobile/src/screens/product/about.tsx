import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { HalalStatusCard } from '@/components/halal-status';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import { CATALOG_INFO } from '@/lib/catalog';
import { halalStatus } from '@/lib/halal';
import { labelCompleteness } from '@/lib/labeling';
import type { ProductCard } from '@/lib/types';
import { radius, spacing, usePalette } from '@/theme';

/** Дата сборки каталога из его версии «2026-10-12-14994» → «12.10.2026». */
function catalogDate(): string {
  const [y, m, d] = CATALOG_INFO.version.split('-');
  return y && m && d ? `${d}.${m}.${y}` : CATALOG_INFO.version;
}

/**
 * «О продукте» — сведения, которые раньше были разбросаны или отсутствовали: штрихкод, производитель,
 * масса, срок годности (его в базе нет — честно говорим «смотрите на упаковке»), статус халал с источником,
 * полнота сведений в нашей базе и откуда они. Внизу — объяснение простым языком через ИИ-помощника.
 * Качество сведений, состав, аллергены и официальные нарушения на карточке разделены: этот блок — про данные.
 */
export function AboutProduct({ card, sourceLabel }: { card: ProductCard; sourceLabel: string }) {
  const t = useT();
  const palette = usePalette();
  const completeness = labelCompleteness(card);
  const missing = completeness.items.filter((item) => !item.present).map((item) => t(`label_${item.key}`));
  const status = useMemo(() => halalStatus(card.facts, new Date()), [card.facts]);

  const rows = [
    { label: t('aboutBarcode'), value: card.barcode },
    { label: t('aboutManufacturer'), value: card.facts?.manufacturer ?? card.brand },
    { label: t('aboutQuantity'), value: card.quantity },
    { label: t('aboutExpiry'), value: t('aboutExpiryUnknown') },
    { label: t('aboutSource'), value: card.facts ? `${sourceLabel} · ${t('aboutCatalogDate', { date: catalogDate() })}` : sourceLabel },
  ].filter((row) => row.value);

  const explain = () => {
    if (!card.barcode) return;
    router.navigate({ pathname: '/assistant', params: { ask: t('explainQuestion', { barcode: card.barcode }), at: String(Date.now()) } });
  };

  return (
    <Card>
      <SectionTitle icon="information-circle-outline" tint="blue">
        {t('aboutTitle')}
      </SectionTitle>
      {rows.map((row) => (
        <View key={row.label} style={[styles.row, { borderBottomColor: palette.border }]}>
          <ThemedText variant="footnote" tone="muted" style={styles.label}>
            {row.label}
          </ThemedText>
          <ThemedText variant="subhead" style={styles.value} selectable>
            {row.value}
          </ThemedText>
        </View>
      ))}

      <View style={styles.block}>
        <View style={styles.progressHead}>
          <ThemedText variant="subhead" style={styles.bold}>
            {t('aboutCompleteness', { present: completeness.present, total: completeness.total })}
          </ThemedText>
        </View>
        <View style={[styles.track, { backgroundColor: palette.surfaceAlt }]}>
          <View style={[styles.fill, { backgroundColor: palette.accent, width: `${(completeness.present / completeness.total) * 100}%` }]} />
        </View>
        {missing.length ? (
          <ThemedText variant="footnote" tone="muted">
            {t('aboutMissing', { items: missing.join(', ') })}
          </ThemedText>
        ) : null}
      </View>

      <HalalStatusCard status={status} />

      {card.barcode ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${t('aboutExplain')}. ${t('aboutExplainHint')}`}
          onPress={explain}
          style={[styles.explain, { backgroundColor: palette.accentSoft }]}
        >
          <Ionicons name="sparkles" size={22} color={palette.accentInk} />
          <View style={styles.flex}>
            <ThemedText variant="headline" color={palette.accentInk}>
              {t('aboutExplain')}
            </ThemedText>
            <ThemedText variant="footnote" color={palette.accentInk}>
              {t('aboutExplainHint')}
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.accentInk} />
        </PressableScale>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { width: 120, paddingTop: 2 },
  value: { flex: 1 },
  block: { gap: spacing.xs, paddingVertical: spacing.xs },
  progressHead: { flexDirection: 'row', alignItems: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  explain: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
});
