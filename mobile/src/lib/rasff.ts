// Уведомления RASFF (система быстрого оповещения ЕС о продуктах и кормах), связанные с Казахстаном.
// Данные вшиты в сборку (assets/rasff.json, собирает `npm run rasff`), поэтому экран работает без сети.
// Два списка: продукты из Казахстана (role: origin) и продукты, которые попали в Казахстан (distribution).
// Здесь только чистые функции: отбор и подсчёты для экрана.

import type { Lang } from '@/constants';

import raw from '../../assets/rasff.json';

export type Tri = { ru: string; kk: string; en: string };

export type RasffRole = 'origin' | 'distribution';
export type RasffRisk = 'serious' | 'potentially_serious' | 'potential' | 'not_serious' | 'none' | 'undecided';

export type RasffFinding = {
  /** Вещество или микроорганизм */
  s: Tri;
  /** Результат анализа; «@detected» — обнаружено (без числа) */
  r?: string;
  u?: string;
  /** Допустимая норма; «@absent» — не допускается */
  m?: string;
  mu?: string;
};

export type RasffItem = {
  id: number;
  /** Номер уведомления в RASFF, например 2026.8200 */
  ref: string;
  /** Дата подтверждения Еврокомиссией, ГГГГ-ММ-ДД */
  date: string;
  role: RasffRole;
  type: 'food' | 'feed' | 'fcm';
  category: string;
  cls: 'alert' | 'border' | 'followup' | 'attention';
  risk: RasffRisk;
  hazard: string;
  product: Tri;
  /** Страна, которая подала уведомление (ISO-код) */
  notifier: string;
  /** Страны происхождения продукта */
  origins: string[];
  findings: RasffFinding[];
  /** Принятые меры, от самых строгих */
  measures: string[];
};

export type RasffData = {
  source: string;
  /** Адрес страницы уведомления: к нему дописывается id */
  url: string;
  /** Когда собраны данные, ГГГГ-ММ-ДД */
  fetched: string;
  labels: Record<'hazards' | 'categories' | 'countries' | 'classifications' | 'risks' | 'measures' | 'types', Record<string, Tri>>;
  items: RasffItem[];
};

export const RASFF = raw as unknown as RasffData;

export type RasffLabelKind = keyof RasffData['labels'];

export function tri(text: Tri | undefined, lang: Lang): string {
  return text?.[lang] || text?.ru || '';
}

/** Подпись из словаря данных; неизвестный ключ — как есть. */
export function rasffLabel(kind: RasffLabelKind, key: string, lang: Lang, data: RasffData = RASFF): string {
  return tri(data.labels[kind][key], lang) || key;
}

export function rasffUrl(item: Pick<RasffItem, 'id'>, data: RasffData = RASFF): string {
  return `${data.url}${item.id}`;
}

export function rasffItems(data: RasffData = RASFF): RasffItem[] {
  return data.items;
}

// ---------- отбор ----------

export type RasffFilters = {
  role: RasffRole;
  /** null — все опасности */
  hazard: string | null;
  /** null — все годы */
  year: number | null;
};

export const RASFF_DEFAULT: RasffFilters = { role: 'origin', hazard: null, year: null };

export const yearOf = (item: RasffItem) => Number(item.date.slice(0, 4));

/** Уведомления по фильтрам, новые первыми (так они и лежат в данных). */
export function selectRasff(items: RasffItem[], filters: RasffFilters): RasffItem[] {
  return items.filter(
    (i) =>
      i.role === filters.role &&
      (filters.hazard == null || i.hazard === filters.hazard) &&
      (filters.year == null || yearOf(i) === filters.year),
  );
}

export const roleCount = (items: RasffItem[], role: RasffRole) => items.filter((i) => i.role === role).length;

/** Опасности с числом уведомлений: частые первыми, при равенстве — по ключу, чтобы порядок не прыгал. */
export function hazardCounts(items: RasffItem[]): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.hazard, (counts.get(item.hazard) ?? 0) + 1);
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/** Уведомления по годам подряд, от первого до последнего; год без уведомлений — 0, а не пропуск. */
export function yearCounts(items: RasffItem[]): { year: number; count: number }[] {
  if (!items.length) return [];
  const years = items.map(yearOf);
  const first = Math.min(...years);
  const last = Math.max(...years);
  const out: { year: number; count: number }[] = [];
  for (let year = first; year <= last; year++) out.push({ year, count: years.filter((y) => y === year).length });
  return out;
}

const UNITS: [RegExp, string][] = [
  [/µg\/kg/g, 'мкг/кг'],
  [/mg\/kg/g, 'мг/кг'],
  [/g\/100\s?g/g, 'г/100 г'],
  [/g\/kg/g, 'г/кг'],
  [/mg\/item/g, 'мг/изделие'],
];
const UNITS_KK: [RegExp, string][] = [
  [/µg\/kg/g, 'мкг/кг'],
  [/mg\/kg/g, 'мг/кг'],
  [/g\/100\s?g/g, 'г/100 г'],
  [/g\/kg/g, 'г/кг'],
  [/mg\/item/g, 'мг/дана'],
];

/** Единицы RASFF по-русски и по-казахски: «mg/kg» → «мг/кг». Незнакомая единица остаётся как есть. */
export function localUnit(unit: string, lang: Lang): string {
  if (lang === 'en') return unit;
  return (lang === 'kk' ? UNITS_KK : UNITS).reduce((text, [re, to]) => text.replace(re, to), unit);
}

/** Насколько тревожен риск: опасность — только «серьёзный», «возможно серьёзный» — внимание. */
export function riskTone(risk: RasffRisk): 'danger' | 'attention' | 'neutral' {
  if (risk === 'serious') return 'danger';
  if (risk === 'potentially_serious') return 'attention';
  return 'neutral';
}
