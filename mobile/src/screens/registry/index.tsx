import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, Platform, ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  type CompareMode,
  filterOptions,
  isDangerous,
  kpis,
  label,
  monthDelta,
  NO_FILTERS,
  type OffenderSortKey,
  offenders,
  paginate,
  type RecordSortKey,
  registryRecords,
  type RegistryFilters,
  selectRecords,
  type SortState,
  sortRecords,
  VIOLATIONS,
  type ViolationKey,
} from '@/lib/registry';
import { exportFileName, offendersSheet, recordsSheet, VIOLATION_TEXT } from '@/lib/registry-text';
import { shareFile } from '@/lib/share-file';
import { buildXlsx, XLSX_MIME, XLSX_UTI } from '@/lib/xlsx';
import { spacing } from '@/theme';

import { ChartsSection } from './charts';
import { type ChipKey, Hero, type PickerKind } from './hero';
import { KpiGrid } from './kpis';
import { OffendersPanel } from './offenders';
import { Toast, useToast } from './parts';
import { FilterPicker, type PickerOption } from './picker';
import { RecordsPanel } from './records';
import { StatusPanel } from './status';
import { useDash } from './use-dash';
import { MapPanel } from './world-map';

type Filterable = 'country' | 'category' | 'violation' | 'region' | 'producer';
type ExportKind = 'offenders' | 'records';
type PickerConfig = { title: string; value: string | number | null; options: PickerOption<string | number | null>[] };

/**
 * Дашборд «Реестр нарушений» — перенос исходного дашборда-артефакта: шапка с фильтрами, итоги,
 * карта, злостные нарушители, графики, сравнение лет и все записи с выгрузкой в Excel.
 * Нажатие на полосу, страну или строку фильтрует весь экран.
 *
 * `producer` приходит с карточки товара («Открыть реестр»): экран открывается с записями
 * этого производителя. Вкладка пересоздаёт экран при каждом таком переходе (см. app/(tabs)/registry.tsx).
 */
export function RegistryScreen({ producer, header }: { producer?: number | null; header?: ReactNode }) {
  const { t, lang, colors } = useDash();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollViewInstance>(null);
  const recordsY = useRef(0);
  const pendingScroll = useRef(false);

  const [filters, setFilters] = useState<RegistryFilters>(() =>
    producer != null ? { ...NO_FILTERS, producer } : NO_FILTERS,
  );
  const [page, setPage] = useState(0);
  const [compareMode, setCompareMode] = useState<CompareMode>('month');
  const [offenderSort, setOffenderSort] = useState<SortState<OffenderSortKey>>({ key: 'total', dir: -1 });
  const [allOffenders, setAllOffenders] = useState(false);
  const [recordSort, setRecordSort] = useState<SortState<RecordSortKey>>({ key: 'year', dir: 1 });
  // Какой список выбран, хранится и после закрытия: иначе лист опустеет, пока уезжает вниз.
  const [picker, setPicker] = useState<PickerKind | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState<ExportKind | null>(null);
  const [toast, showToast] = useToast();

  const records = registryRecords();
  const options = useMemo(() => filterOptions(records), [records]);
  const unknownProducer = t('registryUnknownProducer');

  const selection = useMemo(() => selectRecords(records, filters, unknownProducer), [records, filters, unknownProducer]);
  const kpi = useMemo(() => kpis(selection.rows), [selection.rows]);
  const deltas = useMemo(
    () =>
      filters.year == null
        ? { records: monthDelta(selection.base), dangerous: monthDelta(selection.base, isDangerous) }
        : null,
    [filters.year, selection.base],
  );
  const offenderList = useMemo(
    () => offenders(selection.rows, selection.base, filters.year, offenderSort, lang),
    [selection.rows, selection.base, filters.year, offenderSort, lang],
  );
  const sortedRecords = useMemo(
    () => sortRecords(selection.rows, recordSort, lang, unknownProducer),
    [selection.rows, recordSort, lang, unknownProducer],
  );
  const recordsPage = useMemo(() => paginate(sortedRecords, page), [sortedRecords, page]);

  // ---------- фильтры ----------

  const update = useCallback((patch: Partial<RegistryFilters>) => {
    setFilters((f) => {
      const next = { ...f, ...patch };
      return (Object.keys(patch) as (keyof RegistryFilters)[]).some((k) => f[k] !== next[k]) ? next : f;
    });
    setPage(0);
  }, []);

  /** Повторное нажатие на выбранное снимает фильтр — как в исходном дашборде. */
  const toggle = useCallback(<K extends Filterable>(key: K, value: NonNullable<RegistryFilters[K]>) => {
    setFilters((f) => ({ ...f, [key]: f[key] === value ? null : value }));
    setPage(0);
  }, []);
  const toggleCountry = useCallback((id: number) => toggle('country', id), [toggle]);

  const setYear = useCallback((year: number | null) => update({ year }), [update]);
  const setQuery = useCallback((query: string) => update({ query }), [update]);
  const clear = useCallback((key: ChipKey) => update({ [key]: NO_FILTERS[key] }), [update]);
  const clearAll = useCallback(() => update(NO_FILTERS), [update]);

  // ---------- переход к записям ----------

  const scrollToRecords = useCallback(() => {
    pendingScroll.current = true;
    // Раскладка не изменилась — onLayout не придёт, поэтому прокручиваем и по таймеру.
    setTimeout(() => {
      if (!pendingScroll.current) return;
      pendingScroll.current = false;
      scroll.current?.scrollTo({ y: Math.max(0, recordsY.current - spacing.md), animated: true });
    }, 80);
  }, []);

  const onRecordsLayout = useCallback((event: LayoutChangeEvent) => {
    recordsY.current = event.nativeEvent.layout.y;
    if (!pendingScroll.current) return;
    pendingScroll.current = false;
    scroll.current?.scrollTo({ y: Math.max(0, recordsY.current - spacing.md), animated: true });
  }, []);

  const pickProducer = useCallback(
    (id: number) => {
      update({ producer: id });
      scrollToRecords();
    },
    [update, scrollToRecords],
  );

  // Пришли с карточки товара — сразу к записям производителя.
  const openedWithProducer = useRef(producer != null);
  useEffect(() => {
    if (openedWithProducer.current) scrollToRecords();
  }, [scrollToRecords]);

  const changePage = useCallback(
    (next: number) => {
      setPage(next);
      scrollToRecords();
    },
    [scrollToRecords],
  );

  // ---------- сортировка ----------

  const sortOffenders = useCallback((key: OffenderSortKey) => {
    setOffenderSort((s) => ({
      key,
      dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' || key === 'country' ? 1 : -1,
    }));
  }, []);
  const sortRecordsBy = useCallback((key: RecordSortKey) => {
    setRecordSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }));
    setPage(0);
  }, []);
  const toggleAllOffenders = useCallback(() => setAllOffenders((v) => !v), []);

  // ---------- выгрузка ----------

  const latest = useRef({ offenderList, sortedRecords, filters, lang, t });
  useEffect(() => {
    latest.current = { offenderList, sortedRecords, filters, lang, t };
  });

  const exportSheet = useCallback(
    async (kind: ExportKind) => {
      setBusy(kind);
      const { offenderList: list, sortedRecords: rows, filters: f, lang: language, t: translate } = latest.current;
      try {
        // Дать кнопке показать «занято»: лист собирается в том же потоке и занимает до секунды.
        await new Promise((resolve) => setTimeout(resolve, 50));
        const sheet =
          kind === 'offenders' ? offendersSheet(list, language, translate) : recordsSheet(rows, language, translate);
        const result = await shareFile({
          name: exportFileName(kind, f, language, translate),
          bytes: buildXlsx(sheet),
          mimeType: XLSX_MIME,
          uti: XLSX_UTI,
        });
        // На телефоне ответом служит само меню «Поделиться», в браузере файл скачивается молча.
        if (result === 'unavailable') showToast(translate('registryXlsUnavailable'));
        else if (Platform.OS === 'web') showToast(translate('registryXlsReady'));
      } catch {
        showToast(translate('registryXlsFailed'));
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );
  const exportOffenders = useCallback(() => exportSheet('offenders'), [exportSheet]);
  const exportRecords = useCallback(() => exportSheet('records'), [exportSheet]);

  // ---------- списки фильтров ----------

  let pickerConfig: PickerConfig | null = null;
  if (picker === 'country')
    pickerConfig = {
      title: t('registryFilterCountry'),
      value: filters.country,
      options: [
        { value: null, label: t('registryAllCountries') },
        ...options.countries.map((id) => ({ value: id, label: label('countries', id, lang) })),
      ],
    };
  else if (picker === 'category')
    pickerConfig = {
      title: t('registryFilterCategory'),
      value: filters.category,
      options: [
        { value: null, label: t('registryAllCategories') },
        ...options.categories.map((id) => ({ value: id, label: label('categories', id, lang) })),
      ],
    };
  else if (picker === 'violation')
    pickerConfig = {
      title: t('registryFilterViolation'),
      value: filters.violation,
      options: [
        { value: null, label: t('registryAllViolations') },
        ...VIOLATIONS.map((v) => ({ value: v.key, label: t(VIOLATION_TEXT[v.key]) })),
      ],
    };
  else if (picker === 'region')
    pickerConfig = {
      title: t('registryFilterRegion'),
      value: filters.region,
      options: [
        { value: null, label: t('registryAllRegions') },
        ...options.regions.map((id) => ({ value: id, label: label('regions', id, lang) })),
      ],
    };

  const openPicker = useCallback((kind: PickerKind) => {
    setPicker(kind);
    setPickerOpen(true);
  }, []);
  const choose = (value: string | number | null) => {
    if (picker === 'violation') update({ violation: value as ViolationKey | null });
    else if (picker) update({ [picker]: value as number | null });
    setPickerOpen(false);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}
      >
        {header}
        <Hero
          filters={filters}
          onYear={setYear}
          onQuery={setQuery}
          onPicker={openPicker}
          onClear={clear}
          onClearAll={clearAll}
        />
        <KpiGrid kpi={kpi} deltas={deltas} onDetails={showToast} />
        <StatusPanel />
        <MapPanel rows={selection.map} selected={filters.country} onToggle={toggleCountry} onMessage={showToast} />
        <OffendersPanel
          list={offenderList}
          year={filters.year}
          showAll={allOffenders}
          sort={offenderSort}
          busy={busy === 'offenders'}
          onSort={sortOffenders}
          onToggleAll={toggleAllOffenders}
          onPick={pickProducer}
          onExport={exportOffenders}
        />
        <ChartsSection
          rows={selection.rows}
          base={selection.base}
          filters={filters}
          compareMode={compareMode}
          onCompareMode={setCompareMode}
          onToggle={toggle}
          onDetails={showToast}
        />
        <RecordsPanel
          page={recordsPage}
          total={sortedRecords.length}
          sort={recordSort}
          busy={busy === 'records'}
          onSort={sortRecordsBy}
          onPage={changePage}
          onExport={exportRecords}
          onLayout={onRecordsLayout}
        />
        <ThemedText variant="caption" color={colors.muted} style={[styles.footer, { borderTopColor: colors.line }]}>
          {t('registryFooter')}
        </ThemedText>
      </ScrollView>

      <FilterPicker
        visible={pickerOpen}
        title={pickerConfig?.title ?? ''}
        options={pickerConfig?.options ?? []}
        value={pickerConfig?.value ?? null}
        onSelect={choose}
        onClose={() => setPickerOpen(false)}
      />
      <Toast message={toast} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl * 2 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
});
