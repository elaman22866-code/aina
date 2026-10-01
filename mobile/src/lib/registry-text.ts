// Реестр нарушений на языке интерфейса: подписи видов нарушений, имя файла выгрузки и листы
// Excel — те же столбцы, что в исходном дашборде. Перевод передаётся снаружи (`t`), как в
// fit-text.ts: модуль не зависит от React и проверяется тестами.

import type { Lang } from '@/constants';
import type { Messages } from '@/i18n/ru';

import {
  label,
  type Offender,
  placeName,
  producerName,
  type RegistryFilters,
  type RegistryRecord,
  VIOLATIONS,
  type ViolationKey,
  YEARS,
} from './registry';
import type { XlsxSheet } from './xlsx';

export type Translate = (key: keyof Messages, params?: Record<string, string | number>) => string;

export const VIOLATION_TEXT: Record<ViolationKey, keyof Messages> = {
  label: 'violationLabel',
  phys: 'violationPhys',
  micro: 'violationMicro',
  safety: 'violationSafety',
  fake: 'violationFake',
};

/** Выбранные фильтры для имени файла: «2025_Россия_Молочная-продукция». Поиск в имя не входит. */
export function filterTag(f: RegistryFilters, lang: Lang, t: Translate): string {
  const parts = [f.year == null ? YEARS.join('-') : String(f.year)];
  if (f.country != null) parts.push(label('countries', f.country, lang));
  if (f.category != null) parts.push(label('categories', f.category, lang));
  if (f.violation != null) parts.push(t(VIOLATION_TEXT[f.violation]));
  if (f.region != null) parts.push(label('regions', f.region, lang));
  if (f.producer != null) parts.push(producerName(f.producer));
  return parts
    .join('_')
    .replace(/[\\/:*?"<>|«»]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 120);
}

export function exportFileName(kind: 'offenders' | 'records', f: RegistryFilters, lang: Lang, t: Translate): string {
  const prefix = t(kind === 'offenders' ? 'registryXlsOffendersFile' : 'registryXlsRecordsFile');
  return `${prefix}_${filterTag(f, lang, t)}.xlsx`;
}

/** Лист «Злостные нарушители»: все строки таблицы в её текущем порядке. */
export function offendersSheet(list: Offender[], lang: Lang, t: Translate): XlsxSheet {
  return {
    name: t('registryXlsOffendersSheet'),
    header: [
      t('registryColPlace'),
      t('registryColProducer'),
      t('registryColCountry'),
      t('registryXls2025'),
      t('registryXls2026'),
      t('registryColTotal'),
      ...VIOLATIONS.map((v) => t(VIOLATION_TEXT[v.key])),
      t('registryXlsBoth'),
      t('registryXlsCategories'),
    ],
    rows: list.map((o) => [
      o.place,
      producerName(o.producer),
      o.country == null ? '' : label('countries', o.country, lang),
      o.y2025,
      o.y2026,
      o.total,
      ...o.violations,
      o.both ? t('registryXlsYes') : '',
      o.categories.map((c) => label('categories', c, lang)).join(', '),
    ]),
    widths: [7, 40, 14, 10, 10, 8, 11, 10, 13, 12, 12, 12, 34],
  };
}

/** Виды нарушений в листе записей идут по номеру бита, как в исходной выгрузке: 1 — есть, 0 — нет. */
const BY_BIT = [...VIOLATIONS].sort((a, b) => a.bit - b.bit);

/** Лист «Записи»: все записи под фильтрами, а не только страница на экране. */
export function recordsSheet(list: RegistryRecord[], lang: Lang, t: Translate): XlsxSheet {
  const unknown = t('registryUnknownProducer');
  return {
    name: t('registryXlsRecordsSheet'),
    header: [
      t('registryColYear'),
      t('registryColProducer'),
      t('registryColCountry'),
      t('registryColCategory'),
      t('registryColProduct'),
      t('registryFilterRegion'),
      t('registryColSampling'),
      ...BY_BIT.map((v) => t(VIOLATION_TEXT[v.key])),
      t('registryXlsProtocol'),
    ],
    rows: list.map((r) => [
      r.year,
      r.producer < 0 ? unknown : producerName(r.producer),
      label('countries', r.country, lang),
      label('categories', r.category, lang),
      r.product,
      label('regions', r.region, lang),
      placeName(r.place),
      ...BY_BIT.map((v) => (r.flags >> v.bit) & 1),
      r.protocol,
    ]),
    widths: [6, 34, 14, 22, 50, 22, 50, 12, 9, 11, 11, 11, 18],
  };
}
