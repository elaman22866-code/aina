import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { label, type Offender, type OffenderSortKey, producerName, type SortState, VIOLATIONS } from '@/lib/registry';
import { VIOLATION_TEXT } from '@/lib/registry-text';
import { spacing } from '@/theme';

import { Badge, type Column, DashButton, DataTable, dashStyles, Num, Panel } from './parts';
import { useDash } from './use-dash';

/** Сколько нарушителей видно, пока таблицу не раскрыли. */
export const OFFENDERS_COLLAPSED = 20;

/** Безопасность и фальсификат в таблице выделены красным. */
const SEVERE_FROM = VIOLATIONS.findIndex((v) => v.key === 'safety');

/**
 * Злостные нарушители — 3+ записей в одном году. Сортировка по любому столбцу, кроме категорий;
 * «Место» сортирует по числу записей. Нажатие на строку открывает записи производителя.
 */
export const OffendersPanel = memo(function OffendersPanel({
  list,
  year,
  showAll,
  sort,
  busy,
  onSort,
  onToggleAll,
  onPick,
  onExport,
}: {
  list: Offender[];
  year: number | null;
  showAll: boolean;
  sort: SortState<OffenderSortKey>;
  busy: boolean;
  onSort: (key: OffenderSortKey) => void;
  onToggleAll: () => void;
  onPick: (producer: number) => void;
  onExport: () => void;
}) {
  const { t, fmt, lang, colors } = useDash();
  const shown = showAll ? list : list.slice(0, OFFENDERS_COLLAPSED);
  const count = (n: number, severe = false) =>
    n ? (
      <Num color={severe ? colors.danger : undefined} bold={severe}>
        {fmt(n)}
      </Num>
    ) : (
      <Num faint>0</Num>
    );

  const columns: Column<Offender>[] = [
    { key: 'place', title: t('registryColPlace'), width: 72, numeric: true, sortable: true, render: (o) => <Num>{o.place}</Num> },
    {
      key: 'name',
      title: t('registryColProducer'),
      width: 220,
      sortable: true,
      render: (o) => (
        <View style={styles.maker}>
          <ThemedText variant="footnote" color={colors.text} style={dashStyles.semibold}>
            {producerName(o.producer)}
          </ThemedText>
          {o.both || o.severe ? (
            <View style={dashStyles.wrap}>
              {o.both ? <Badge label={t('registryBadgeRepeat')} background={colors.goldSoft} color={colors.goldInk} /> : null}
              {o.severe ? <Badge label={t('registryBadgeSevere')} background={colors.dangerSoft} color={colors.danger} /> : null}
            </View>
          ) : null}
        </View>
      ),
    },
    {
      key: 'country',
      title: t('registryColCountry'),
      width: 108,
      sortable: true,
      render: (o) => (
        <ThemedText variant="footnote" color={colors.text}>
          {o.country == null ? '' : label('countries', o.country, lang)}
        </ThemedText>
      ),
    },
    { key: 'y2025', title: '2025', width: 60, numeric: true, sortable: true, render: (o) => count(o.y2025) },
    { key: 'y2026', title: '2026', width: 60, numeric: true, sortable: true, render: (o) => count(o.y2026) },
    {
      key: 'total',
      title: t('registryColTotal'),
      width: 64,
      numeric: true,
      sortable: true,
      render: (o) => <Num bold>{fmt(o.total)}</Num>,
    },
    ...VIOLATIONS.map(
      (v, i): Column<Offender> => ({
        key: v.key,
        title: t(VIOLATION_TEXT[v.key]),
        width: 112,
        numeric: true,
        sortable: true,
        render: (o) => count(o.violations[i], i >= SEVERE_FROM && o.violations[i] > 0),
      }),
    ),
    {
      key: 'categories',
      title: t('registryColCategories'),
      width: 200,
      render: (o) => (
        <ThemedText variant="footnote" color={colors.muted}>
          {o.categories.map((c) => label('categories', c, lang)).join(', ')}
        </ThemedText>
      ),
    },
  ];

  return (
    <Panel
      title={t('registryOffenders')}
      lead={t('registryOffendersLead', { year: year == null ? '' : ` (${year})`, count: fmt(list.length) })}
      mark={colors.danger}
      tools={<DashButton title={t('registryDownload')} onPress={onExport} busy={busy} disabled={!list.length} />}
    >
      <DataTable
        columns={columns}
        rows={shown}
        rowKey={(o) => o.producer}
        sort={sort}
        onSort={(key) => onSort(key === 'place' ? 'total' : (key as OffenderSortKey))}
        onRowPress={(o) => onPick(o.producer)}
        empty={t('registryOffendersEmpty')}
      />
      {list.length ? (
        <View style={styles.footer}>
          <ThemedText variant="footnote" color={colors.textAlt} style={dashStyles.flex}>
            {t('registryShown', { shown: fmt(shown.length), total: fmt(list.length) })}
          </ThemedText>
          {list.length > OFFENDERS_COLLAPSED ? (
            <DashButton title={showAll ? t('registryShowFirst') : t('registryShowAllRows')} onPress={onToggleAll} />
          ) : null}
        </View>
      ) : null}
    </Panel>
  );
});

const styles = StyleSheet.create({
  maker: { gap: spacing.xs },
  footer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
