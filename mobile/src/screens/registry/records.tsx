import { memo } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import {
  hasViolation,
  label,
  type Page,
  placeName,
  producerName,
  type RecordSortKey,
  type RegistryRecord,
  type SortState,
  UNKNOWN_COUNTRY,
  VIOLATIONS,
} from '@/lib/registry';
import { VIOLATION_TEXT } from '@/lib/registry-text';
import { spacing } from '@/theme';

import { Badge, type Column, DashButton, DataTable, dashStyles, Num, Panel } from './parts';
import { useDash } from './use-dash';

const SEVERE_FROM = VIOLATIONS.findIndex((v) => v.key === 'safety');

/**
 * Записи реестра по всем фильтрам — по 25 на странице. В Excel уходят все записи
 * в текущем порядке сортировки, а не только видимая страница.
 */
export const RecordsPanel = memo(function RecordsPanel({
  page,
  total,
  sort,
  busy,
  onSort,
  onPage,
  onExport,
  onLayout,
}: {
  page: Page<RegistryRecord>;
  total: number;
  sort: SortState<RecordSortKey>;
  busy: boolean;
  onSort: (key: RecordSortKey) => void;
  onPage: (page: number) => void;
  onExport: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}) {
  const { t, fmt, lang, colors } = useDash();

  const columns: Column<RegistryRecord>[] = [
    { key: 'year', title: t('registryColYear'), width: 60, sortable: true, render: (r) => <Num>{r.year}</Num> },
    {
      key: 'producer',
      title: t('registryColProducer'),
      width: 170,
      sortable: true,
      render: (r) =>
        r.producer < 0 ? (
          <ThemedText variant="footnote" color={colors.muted}>
            {t('registryUnknownShort')}
          </ThemedText>
        ) : (
          <ThemedText variant="footnote" color={colors.text} style={dashStyles.semibold}>
            {producerName(r.producer)}
          </ThemedText>
        ),
    },
    {
      key: 'country',
      title: t('registryColCountry'),
      width: 112,
      sortable: true,
      render: (r) => (
        <ThemedText variant="footnote" color={r.country === UNKNOWN_COUNTRY ? colors.muted : colors.text}>
          {r.country === UNKNOWN_COUNTRY ? '—' : label('countries', r.country, lang)}
        </ThemedText>
      ),
    },
    {
      key: 'category',
      title: t('registryColCategory'),
      width: 132,
      sortable: true,
      render: (r) => (
        <ThemedText variant="footnote" color={colors.muted}>
          {label('categories', r.category, lang)}
        </ThemedText>
      ),
    },
    {
      key: 'product',
      title: t('registryColProduct'),
      width: 240,
      render: (r) => (
        <ThemedText variant="footnote" color={colors.text}>
          {r.product}
        </ThemedText>
      ),
    },
    {
      key: 'region',
      title: t('registryColSampling'),
      width: 220,
      sortable: true,
      render: (r) => (
        <View style={styles.place}>
          <ThemedText variant="footnote" color={colors.text}>
            {label('regions', r.region, lang)}
          </ThemedText>
          <ThemedText variant="caption" color={colors.muted}>
            {placeName(r.place)}
          </ThemedText>
        </View>
      ),
    },
    {
      key: 'violations',
      title: t('registryColViolations'),
      width: 160,
      render: (r) => (
        <View style={styles.badges}>
          {VIOLATIONS.map((v, i) =>
            hasViolation(r, v.key) ? (
              <Badge
                key={v.key}
                label={t(VIOLATION_TEXT[v.key])}
                dot={colors.violations[i]}
                background={i >= SEVERE_FROM ? colors.dangerSoft : colors.surfaceAlt}
                color={i >= SEVERE_FROM ? colors.danger : colors.text}
                bold={i >= SEVERE_FROM}
              />
            ) : null,
          )}
        </View>
      ),
    },
    {
      key: 'protocol',
      title: t('registryColProtocol'),
      width: 160,
      render: (r) => (
        <View style={styles.place}>
          {/* Каждая запись — протокол испытаний из публикации КСЭК: нарушение подтверждено. */}
          <Badge label={t('registryStatusConfirmedShort')} background={colors.goodSoft} color={colors.good} bold />
          <ThemedText variant="caption" color={colors.muted} style={dashStyles.mono}>
            {r.protocol ? t('registryProtocolNumber', { number: r.protocol }) : '—'}
          </ThemedText>
        </View>
      ),
    },
  ];

  return (
    <Panel
      title={t('registryRecordsTitle')}
      lead={t('registryRecordsLead')}
      mark={colors.gold}
      onLayout={onLayout}
      tools={<DashButton primary title={t('registryDownload')} onPress={onExport} busy={busy} disabled={!total} />}
    >
      <DataTable
        columns={columns}
        rows={page.items}
        rowKey={(r) => r.index}
        sort={sort}
        onSort={(key) => onSort(key as RecordSortKey)}
        empty={t('registryNoRecords')}
      />
      <View style={styles.pager}>
        <ThemedText variant="footnote" color={colors.textAlt}>
          {total
            ? t('registryRange', { from: fmt(page.from), to: fmt(page.to), total: fmt(total) })
            : t('registryNoRows')}
        </ThemedText>
        <View style={dashStyles.row}>
          <DashButton title={t('registryPrev')} onPress={() => onPage(page.page - 1)} disabled={page.page === 0} />
          <ThemedText
            variant="footnote"
            color={colors.textAlt}
            style={[dashStyles.mono, styles.pageNumber]}
            accessibilityLabel={t('registryPage', { page: page.page + 1, pages: page.pages })}
          >
            {page.page + 1} / {page.pages}
          </ThemedText>
          <DashButton
            title={t('registryNext')}
            onPress={() => onPage(page.page + 1)}
            disabled={page.page >= page.pages - 1}
          />
        </View>
      </View>
    </Panel>
  );
});

const styles = StyleSheet.create({
  place: { gap: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pager: { gap: spacing.sm },
  pageNumber: { minWidth: 64, textAlign: 'center' },
});
