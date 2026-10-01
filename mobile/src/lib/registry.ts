// Реестр несоответствующей пищевой продукции (2025 — 12 месяцев, 2026 — 8 месяцев).
// Данные вшиты в сборку (assets/registry.json), поэтому экран работает без сети.
// Здесь только чистые функции: фильтры и подсчёты дашборда (повторяют исходный дашборд-артефакт)
// и поиск производителя товара в реестре. Подписи на языке интерфейса — в registry-text.ts.

import type { Lang } from '@/constants';

import raw from '../../assets/registry.json';

/** Виды нарушений в порядке показа. bit — номер бита в записи. */
export const VIOLATIONS = [
  { key: 'label', bit: 3 },
  { key: 'phys', bit: 1 },
  { key: 'micro', bit: 0 },
  { key: 'safety', bit: 2 },
  { key: 'fake', bit: 4 },
] as const;
export type ViolationKey = (typeof VIOLATIONS)[number]['key'];

const BIT = Object.fromEntries(VIOLATIONS.map((v) => [v.key, v.bit])) as Record<ViolationKey, number>;

/** Опасные нарушения: микробиология, безопасность, фальсификат. Маркировка и физ.-хим. — нет. */
const DANGER_MASK = (1 << 0) | (1 << 2) | (1 << 4);
/** Отметка у нарушителя «безопасность / фальсификат» — без микробиологии, как в исходном дашборде. */
const SEVERE: ViolationKey[] = ['safety', 'fake'];

export type RegistryProducer = { name: string; key: string; country: number; match: 0 | 1 };
type Labels = Record<Lang, string[]>;
export type RegistryData = {
  version: string;
  /** Месяцев в выгрузке каждого года */
  period: Record<string, number>;
  categories: Labels;
  regions: Labels;
  countries: Labels;
  /** ISO-код страны для карты, по порядку countries; у «Не установлена» — пусто */
  iso: string[];
  producers: RegistryProducer[];
  /** Места отбора: магазин и адрес, как записано в реестре */
  places: string[];
  /** [год, производитель (-1 — не указан), страна, категория, область, биты нарушений, продукция, протокол, место] */
  records: [number, number, number, number, number, number, string, string, number][];
};

export type RegistryRecord = {
  /** Порядковый номер в реестре: при равных значениях сортировка сохраняет этот порядок */
  index: number;
  year: number;
  /** -1 — производитель не указан */
  producer: number;
  country: number;
  category: number;
  region: number;
  place: number;
  flags: number;
  product: string;
  protocol: string;
};

export const REGISTRY = raw as unknown as RegistryData;

/** Годы выгрузок, по порядку. Сколько месяцев в каждом — REGISTRY.period. */
export const YEARS = [2025, 2026] as const;
/** «Не установлена» — первая в подписях стран; на карте и в графике стран её нет. */
export const UNKNOWN_COUNTRY = 0;

let cachedRecords: RegistryRecord[] | null = null;
export function registryRecords(data: RegistryData = REGISTRY): RegistryRecord[] {
  if (data === REGISTRY && cachedRecords) return cachedRecords;
  const list = data.records.map(([year, producer, country, category, region, flags, product, protocol, place], index) => ({
    index,
    year,
    producer,
    country,
    category,
    region,
    place,
    flags,
    product,
    protocol,
  }));
  if (data === REGISTRY) cachedRecords = list;
  return list;
}

export const hasViolation = (record: RegistryRecord, key: ViolationKey) => ((record.flags >> BIT[key]) & 1) === 1;
export const isDangerous = (record: RegistryRecord) => (record.flags & DANGER_MASK) !== 0;

export function producerName(id: number, data: RegistryData = REGISTRY): string {
  return data.producers[id]?.name ?? '';
}

export function placeName(id: number, data: RegistryData = REGISTRY): string {
  return data.places[id] ?? '';
}

export function label(kind: 'categories' | 'regions' | 'countries', id: number, lang: Lang, data: RegistryData = REGISTRY) {
  return data[kind][lang]?.[id] ?? data[kind].ru[id] ?? '';
}

// ---------- фильтры ----------

export type RegistryFilters = {
  /** null — оба года */
  year: number | null;
  country: number | null;
  category: number | null;
  violation: ViolationKey | null;
  region: number | null;
  producer: number | null;
  /** Строка поиска как есть; сравнение без учёта регистра и «ё» */
  query: string;
};

export const NO_FILTERS: RegistryFilters = {
  year: null,
  country: null,
  category: null,
  violation: null,
  region: null,
  producer: null,
  query: '',
};

/** Текст для поиска: без регистра и «ё» («Ёлочка» найдёт «елочка»). */
export function searchKey(text: string): string {
  return text.trim().toLowerCase().replaceAll('ё', 'е');
}

const haystacks = new WeakMap<RegistryRecord, string>();
/** Где ищет строка поиска: производитель, продукция, место отбора, номер протокола. */
function haystack(r: RegistryRecord): string {
  let text = haystacks.get(r);
  if (text === undefined) {
    text = searchKey([producerName(r.producer), r.product, placeName(r.place), r.protocol].join('\n'));
    haystacks.set(r, text);
  }
  return text;
}

function passes(
  r: RegistryRecord,
  f: RegistryFilters,
  query: string,
  unknownProducer: string,
  skip: 'year' | 'country' | null,
): boolean {
  if (skip !== 'year' && f.year != null && r.year !== f.year) return false;
  if (skip !== 'country' && f.country != null && r.country !== f.country) return false;
  if (f.category != null && r.category !== f.category) return false;
  if (f.violation != null && !hasViolation(r, f.violation)) return false;
  if (f.region != null && r.region !== f.region) return false;
  if (f.producer != null && r.producer !== f.producer) return false;
  if (query && !haystack(r).includes(query) && !(r.producer < 0 && unknownProducer.includes(query))) return false;
  return true;
}

export type RegistrySelection = {
  /** Все фильтры, кроме года: столбцы 2025 и 2026 и сравнение лет */
  base: RegistryRecord[];
  /** Все фильтры */
  rows: RegistryRecord[];
  /** Все фильтры, кроме страны: карта показывает все страны и выделяет выбранную */
  map: RegistryRecord[];
};

/**
 * Записи под фильтры. `unknownProducer` — подпись «Производитель не указан» на языке интерфейса:
 * поиск по ней находит записи без производителя, как в исходном дашборде.
 */
export function selectRecords(records: RegistryRecord[], f: RegistryFilters, unknownProducer = ''): RegistrySelection {
  const query = searchKey(f.query);
  const unknown = searchKey(unknownProducer);
  const base = records.filter((r) => passes(r, f, query, unknown, 'year'));
  const rows = f.year == null ? base : base.filter((r) => r.year === f.year);
  const map = f.country == null ? rows : records.filter((r) => passes(r, f, query, unknown, 'country'));
  return { base, rows, map };
}

/** Подсчёт по ключу: по убыванию, при равенстве — в порядке первого появления. */
export function countBy(rows: RegistryRecord[], key: (r: RegistryRecord) => number): [number, number][] {
  const counts = new Map<number, number>();
  for (const r of rows) {
    const k = key(r);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export type FilterOptions = { countries: number[]; categories: number[]; regions: number[] };

/** Пункты списков фильтров: чаще встречающиеся — выше. Неустановленной страны в списке нет. */
export function filterOptions(records: RegistryRecord[]): FilterOptions {
  return {
    countries: countBy(
      records.filter((r) => r.country !== UNKNOWN_COUNTRY),
      (r) => r.country,
    ).map(([id]) => id),
    categories: countBy(records, (r) => r.category).map(([id]) => id),
    regions: countBy(records, (r) => r.region).map(([id]) => id),
  };
}

// ---------- итоги ----------

/**
 * Злостные нарушители: производители с тремя и более записями в одном году.
 * Годы не складываются: 2 записи в 2025 и 2 в 2026 — ещё не злостный.
 */
export function repeatOffenderIds(rows: RegistryRecord[]): Set<number> {
  const counts = new Map<number, number>();
  for (const r of rows) {
    if (r.producer < 0) continue;
    const key = r.producer * 10_000 + r.year;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const ids = new Set<number>();
  for (const [key, n] of counts) if (n >= 3) ids.add(Math.floor(key / 10_000));
  return ids;
}

export type RegistryKpis = {
  records: number;
  /** Разных производителей с известным названием */
  producers: number;
  repeatOffenders: number;
  unknownProducer: number;
  dangerous: number;
  /** Записей с каждым видом нарушения */
  violations: Record<ViolationKey, number>;
};

export function kpis(rows: RegistryRecord[]): RegistryKpis {
  const producers = new Set<number>();
  const violations = { label: 0, phys: 0, micro: 0, safety: 0, fake: 0 };
  let unknownProducer = 0;
  let dangerous = 0;
  for (const r of rows) {
    if (r.producer < 0) unknownProducer += 1;
    else producers.add(r.producer);
    if (isDangerous(r)) dangerous += 1;
    for (const v of VIOLATIONS) if (hasViolation(r, v.key)) violations[v.key] += 1;
  }
  return {
    records: rows.length,
    producers: producers.size,
    repeatOffenders: repeatOffenderIds(rows).size,
    unknownProducer,
    dangerous,
    violations,
  };
}

export type MonthDelta = { before: number; after: number; change: number };

/**
 * Изменение среднего числа записей в месяц: 2026 (8 месяцев) к 2025 (12 месяцев).
 * null — если в 2025 таких записей не было: процент от нуля не посчитать.
 */
export function monthDelta(
  base: RegistryRecord[],
  pred: (r: RegistryRecord) => boolean = () => true,
  data: RegistryData = REGISTRY,
): MonthDelta | null {
  const [first, second] = YEARS;
  let a = 0;
  let b = 0;
  for (const r of base) {
    if (!pred(r)) continue;
    if (r.year === first) a += 1;
    else if (r.year === second) b += 1;
  }
  const before = a / data.period[first];
  const after = b / data.period[second];
  return before ? { before, after, change: (after - before) / before } : null;
}

// ---------- злостные нарушители ----------

export type SortState<K extends string> = { key: K; dir: 1 | -1 };
export type OffenderSortKey = 'total' | 'name' | 'country' | 'y2025' | 'y2026' | ViolationKey;

export type Offender = {
  producer: number;
  /** Записей в 2025 и 2026 — с остальными фильтрами, но без фильтра года */
  y2025: number;
  y2026: number;
  /** Всего за выбранный год или за оба */
  total: number;
  /** Записей по видам нарушений, порядок VIOLATIONS */
  violations: number[];
  /** Чаще всего указанная страна; null — ни разу не установлена */
  country: number | null;
  /** Две самые частые категории */
  categories: number[];
  /** Нарушения в обоих годах */
  both: boolean;
  /** Есть нарушения безопасности или фальсификат */
  severe: boolean;
  /** Место по числу записей; у равных — одно место */
  place: number;
};

function collator(lang: Lang) {
  return new Intl.Collator(lang).compare;
}

/** Самый частый ключ; при равенстве — встреченный первым. */
function topKeys(counts: Map<number, number>, n: number): number[] {
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

/**
 * Таблица злостных нарушителей. Кто злостный — решают записи выбранного года (`rows`),
 * а столбцы 2025 и 2026 считаются по `base` — тем же фильтрам без года.
 */
export function offenders(
  rows: RegistryRecord[],
  base: RegistryRecord[],
  year: number | null,
  sort: SortState<OffenderSortKey>,
  lang: Lang,
): Offender[] {
  const repeat = repeatOffenderIds(rows);
  type Acc = { y2025: number; y2026: number; violations: number[]; categories: Map<number, number>; countries: Map<number, number> };
  const acc = new Map<number, Acc>();
  for (const r of base) {
    if (!repeat.has(r.producer)) continue;
    let a = acc.get(r.producer);
    if (!a) {
      a = { y2025: 0, y2026: 0, violations: VIOLATIONS.map(() => 0), categories: new Map(), countries: new Map() };
      acc.set(r.producer, a);
    }
    if (r.year === YEARS[0]) a.y2025 += 1;
    else a.y2026 += 1;
    VIOLATIONS.forEach((v, i) => {
      if (hasViolation(r, v.key)) a.violations[i] += 1;
    });
    a.categories.set(r.category, (a.categories.get(r.category) ?? 0) + 1);
    if (r.country !== UNKNOWN_COUNTRY) a.countries.set(r.country, (a.countries.get(r.country) ?? 0) + 1);
  }

  const list: Offender[] = [...acc].map(([producer, a]) => ({
    producer,
    y2025: a.y2025,
    y2026: a.y2026,
    total: year == null ? a.y2025 + a.y2026 : year === YEARS[0] ? a.y2025 : a.y2026,
    violations: a.violations,
    country: topKeys(a.countries, 1)[0] ?? null,
    categories: topKeys(a.categories, 2),
    both: a.y2025 > 0 && a.y2026 > 0,
    severe: SEVERE.some((key) => a.violations[VIOLATIONS.findIndex((v) => v.key === key)] > 0),
    place: 0,
  }));

  const compare = collator(lang);
  const value = (o: Offender): string | number => {
    switch (sort.key) {
      case 'name':
        return producerName(o.producer);
      case 'country':
        return o.country == null ? '' : label('countries', o.country, lang);
      case 'total':
      case 'y2025':
      case 'y2026':
        return o[sort.key];
      default:
        return o.violations[VIOLATIONS.findIndex((v) => v.key === sort.key)];
    }
  };
  list.sort((a, b) => {
    const x = value(a);
    const y = value(b);
    const c = typeof x === 'string' ? compare(x, y as string) : x - (y as number);
    return c * sort.dir || b.total - a.total;
  });

  let place = 0;
  let previous = -1;
  [...list]
    .sort((a, b) => b.total - a.total)
    .forEach((o, i) => {
      if (o.total !== previous) {
        place = i + 1;
        previous = o.total;
      }
      o.place = place;
    });
  return list;
}

// ---------- графики ----------

export type ViolationShare = { key: ViolationKey; count: number; share: number };

/** Сколько записей с каждым видом нарушения и какая это доля записей. */
export function violationsChart(rows: RegistryRecord[]): ViolationShare[] {
  const total = rows.length || 1;
  return VIOLATIONS.map((v) => {
    const count = rows.filter((r) => hasViolation(r, v.key)).length;
    return { key: v.key, count, share: count / total };
  }).sort((a, b) => b.count - a.count);
}

export type RegionBar = { id: number; total: number; dangerous: number };

export function regionsChart(rows: RegistryRecord[]): RegionBar[] {
  const dangerous = new Map<number, number>();
  for (const r of rows) if (isDangerous(r)) dangerous.set(r.region, (dangerous.get(r.region) ?? 0) + 1);
  return countBy(rows, (r) => r.region).map(([id, total]) => ({ id, total, dangerous: dangerous.get(id) ?? 0 }));
}

export type ProducerBar = { id: number; total: number; violations: number[] };

/**
 * Производители с наибольшим числом записей и их записи по видам нарушений.
 * `max` — длина самой длинной полосы: видов в записи бывает несколько, поэтому сумма
 * частей полосы больше числа записей.
 */
export function producersChart(rows: RegistryRecord[], limit = 15): { items: ProducerBar[]; max: number } {
  const known = rows.filter((r) => r.producer >= 0);
  const items = countBy(known, (r) => r.producer)
    .slice(0, limit)
    .map(([id, total]) => {
      const violations = VIOLATIONS.map(() => 0);
      for (const r of known) {
        if (r.producer !== id) continue;
        VIOLATIONS.forEach((v, i) => {
          if (hasViolation(r, v.key)) violations[i] += 1;
        });
      }
      return { id, total, violations };
    });
  const max = Math.max(1, ...items.map((p) => p.violations.reduce((s, n) => s + n, 0)));
  return { items, max };
}

export type CountBar = { id: number; total: number };

export function countriesChart(rows: RegistryRecord[], limit = 12): CountBar[] {
  return countryCounts(rows)
    .slice(0, limit)
    .map(([id, total]) => ({ id, total }));
}

export function categoriesChart(rows: RegistryRecord[]): CountBar[] {
  return countBy(rows, (r) => r.category).map(([id, total]) => ({ id, total }));
}

export type CompareMode = 'month' | 'total';
export type YearCompare = { id: number; before: number; after: number; change: number | null };

/**
 * 2025 и 2026 по категориям — всегда оба года, выбор года не учитывается.
 * В режиме «месяц» — среднее в месяц (2026 год неполный, в нём 8 месяцев).
 */
export function yearComparison(base: RegistryRecord[], mode: CompareMode, data: RegistryData = REGISTRY): YearCompare[] {
  const [first, second] = YEARS;
  return countBy(base, (r) => r.category).map(([id]) => {
    let a = 0;
    let b = 0;
    for (const r of base) {
      if (r.category !== id) continue;
      if (r.year === first) a += 1;
      else if (r.year === second) b += 1;
    }
    const before = mode === 'month' ? a / data.period[first] : a;
    const after = mode === 'month' ? b / data.period[second] : b;
    return { id, before, after, change: before ? (after - before) / before : null };
  });
}

// ---------- карта ----------

/** Ступени заливки карты по числу записей; последняя — 200 и больше. */
export const MAP_BINS: readonly (readonly [number, number])[] = [
  [1, 2],
  [3, 9],
  [10, 49],
  [50, 199],
  [200, Infinity],
];

/** Номер ступени заливки; -1 — записей нет. */
export function mapBin(count: number): number {
  return MAP_BINS.findIndex(([lo, hi]) => count >= lo && count <= hi);
}

/** Записей по странам производителей, без неустановленной страны; больше — выше. */
export function countryCounts(rows: RegistryRecord[]): [number, number][] {
  return countBy(
    rows.filter((r) => r.country !== UNKNOWN_COUNTRY),
    (r) => r.country,
  );
}

export type CountryFocus = {
  id: number;
  records: number;
  producers: number;
  dangerous: number;
  /** Самые частые производители: [производитель, записей] */
  top: [number, number][];
};

export function countryFocus(rows: RegistryRecord[], id: number): CountryFocus {
  const own = rows.filter((r) => r.country === id);
  const makers = countBy(
    own.filter((r) => r.producer >= 0),
    (r) => r.producer,
  );
  return {
    id,
    records: own.length,
    producers: makers.length,
    dangerous: own.filter(isDangerous).length,
    top: makers.slice(0, 3),
  };
}

// ---------- записи ----------

export type RecordSortKey = 'year' | 'producer' | 'country' | 'category' | 'region';
export const RECORDS_PER_PAGE = 25;

/** Записи по выбранному столбцу; при равенстве — в порядке реестра. */
export function sortRecords(
  rows: RegistryRecord[],
  sort: SortState<RecordSortKey>,
  lang: Lang,
  unknownProducer: string,
): RegistryRecord[] {
  if (sort.key === 'year') return [...rows].sort((a, b) => (a.year - b.year) * sort.dir || a.index - b.index);
  const text = (r: RegistryRecord): string => {
    switch (sort.key) {
      case 'producer':
        return r.producer < 0 ? unknownProducer : producerName(r.producer);
      case 'country':
        return label('countries', r.country, lang);
      case 'category':
        return label('categories', r.category, lang);
      default:
        return label('regions', r.region, lang);
    }
  };
  const compare = collator(lang);
  return rows
    .map((r) => ({ r, key: text(r) }))
    .sort((a, b) => compare(a.key, b.key) * sort.dir || a.r.index - b.r.index)
    .map(({ r }) => r);
}

export type Page<T> = { items: T[]; page: number; pages: number; from: number; to: number };

/** Страница списка; номер за пределами списка прижимается к последней странице. */
export function paginate<T>(list: T[], page: number, size = RECORDS_PER_PAGE): Page<T> {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  const items = list.slice(current * size, current * size + size);
  return { items, page: current, pages, from: current * size + 1, to: current * size + items.length };
}

// ---------- сводка по производителю (ассистент) ----------

export type ProducerSummary = {
  id: number;
  records: number;
  /** Записей по годам выгрузки */
  byYear: Record<number, number>;
  dangerous: number;
  /** Злостный: 3+ записи в одном году */
  repeatOffender: boolean;
};

let summaries: Map<number, ProducerSummary> | null = null;

function allSummaries(): Map<number, ProducerSummary> {
  if (summaries) return summaries;
  const map = new Map<number, ProducerSummary>();
  for (const r of registryRecords()) {
    if (r.producer < 0) continue;
    let s = map.get(r.producer);
    if (!s) {
      s = { id: r.producer, records: 0, byYear: {}, dangerous: 0, repeatOffender: false };
      map.set(r.producer, s);
    }
    s.records += 1;
    s.byYear[r.year] = (s.byYear[r.year] ?? 0) + 1;
    if (isDangerous(r)) s.dangerous += 1;
  }
  for (const s of map.values()) s.repeatOffender = Object.values(s.byYear).some((n) => n >= 3);
  summaries = map;
  return map;
}

export function producerSummary(id: number): ProducerSummary | null {
  return allSummaries().get(id) ?? null;
}

/** Есть ли в словах названия подряд идущие слова, которые вместе дают `key` («масло»+«дел» = «маслодел»). */
function hasWordRun(words: string[], key: string): boolean {
  for (let i = 0; i < words.length; i++) {
    let joined = '';
    for (let j = i; j < words.length && joined.length < key.length; j++) {
      joined += words[j];
      if (joined === key) return true;
    }
  }
  return false;
}

/**
 * Производители, в названии которых запрос стоит целыми словами — без форм собственности, кавычек
 * и регистра: «Масло-Дел» находит и ТОО «Масло-Дел», и ООО «Маслодел», но не «маслодельный
 * комбинат». Больше записей — выше.
 */
export function searchProducers(query: string, limit = 5): ProducerSummary[] {
  const key = normalizeName(query);
  if (key.length < 3) return [];
  return REGISTRY.producers
    .flatMap((p, i) => {
      const summary = p.key.includes(key) && hasWordRun(nameWords(p.name), key) ? producerSummary(i) : null;
      return summary ? [summary] : [];
    })
    .sort((a, b) => b.records - a.records || a.id - b.id)
    .slice(0, limit);
}

/** Производители с наибольшим числом записей. */
export function topProducers(limit = 5): ProducerSummary[] {
  return [...allSummaries().values()].sort((a, b) => b.records - a.records || a.id - b.id).slice(0, limit);
}

export function repeatOffenderCount(): number {
  return [...allSummaries().values()].filter((s) => s.repeatOffender).length;
}

/** Страна производителя по реестру (самая частая в его записях); null — не установлена. */
export function producerCountry(id: number): number | null {
  const country = REGISTRY.producers[id]?.country;
  return country == null || country === UNKNOWN_COUNTRY ? null : country;
}

// ---------- производитель товара в реестре ----------

const LEGAL_FORMS = new Set([
  'ооо', 'тоо', 'ао', 'оао', 'зао', 'пао', 'ип', 'чп', 'сп', 'осоо',
  'llc', 'ltd', 'co', 'inc', 'limited', 'company', 'филиал', 'gmbh', 'as',
]);

/** Слова названия без форм собственности, скобок, кавычек и знаков. */
function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(/\(.*?\)/g, ' ')
    .split(/[^a-zа-я0-9әғқңөұүһі]+/u)
    .filter((t) => t && !LEGAL_FORMS.has(t));
}

/** «ОАО "Брестский мясокомбинат"» и «Брестский Мясокомбинат» → «брестскиймясокомбинат». */
export function normalizeName(name: string): string {
  return nameWords(name).join('');
}

/** Названия, которые стоит сверить: части в кавычках и начало строки производителя, бренд. */
function candidateNames(brand: string | null | undefined, manufacturer: string | null | undefined): Set<string> {
  const names: string[] = [];
  if (manufacturer) {
    for (const m of manufacturer.matchAll(/[«"“„]([^»"”]{2,60})[»"”]/g)) names.push(m[1]);
    names.push(manufacturer.split(/[,;(:]/)[0]);
  }
  if (brand) names.push(brand);
  return new Set(names.map(normalizeName).filter((n) => n.length >= 4));
}

let matchIndex: Map<string, number[]> | null = null;

/**
 * Производители реестра с тем же названием, что у производителя или бренда товара.
 * Совпадение только целым названием (не частью слова) и только для производителей с 2+ записями
 * и настоящим названием — иначе «Победа» или «Россия» совпадали бы с чем угодно.
 * Это совпадение названия, а не этого товара: экран обязан так и сказать.
 */
export function findProducers(
  brand: string | null | undefined,
  manufacturer: string | null | undefined,
  data: RegistryData = REGISTRY,
): number[] {
  let index = data === REGISTRY ? matchIndex : null;
  if (!index) {
    index = new Map();
    data.producers.forEach((p, i) => {
      if (!p.match) return;
      index!.set(p.key, [...(index!.get(p.key) ?? []), i]);
    });
    if (data === REGISTRY) matchIndex = index;
  }
  const found = new Set<number>();
  for (const name of candidateNames(brand, manufacturer)) for (const i of index.get(name) ?? []) found.add(i);
  return [...found];
}
