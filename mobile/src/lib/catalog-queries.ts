// Запросы к офлайн-каталогу, вынесенные из catalog.ts, чтобы их можно было проверить тестами
// без нативного модуля expo-sqlite. Здесь нет ввода-вывода — только SQL и разбор строк.

import type { CatalogProduct } from './catalog';

export type ProductRow = {
  barcode: string;
  name_ru: string | null;
  name_kk: string | null;
  name_en: string | null;
  brand: string | null;
  manufacturer: string | null;
  quantity: string | null;
  categories: string | null;
  ingredients_text: string | null;
  ingredients_lang: string | null;
  allergen_tags: string | null;
  trace_tags: string | null;
  image_front_url: string | null;
  energy_kcal_100g: number | null;
  proteins_100g: number | null;
  fat_100g: number | null;
  saturated_fat_100g: number | null;
  carbohydrates_100g: number | null;
  sugars_100g: number | null;
  fiber_100g: number | null;
  salt_100g: number | null;
  nutriscore: string | null;
  nova_group: number | null;
  is_halal: number | null;
  halal_cert: string | null;
  on_kz_shelf: number | null;
  source: string | null;
};

export type SearchFilters = {
  /** только товары, найденные на полке в Казахстане */
  onKzShelf?: boolean;
  /** только с отметкой «халал» */
  halal?: boolean;
  /** исключить товары с этими аллергенами (коды как в каталоге: milk, gluten, …) */
  withoutAllergens?: string[];
  /** не больше N г сахара на 100 г */
  maxSugar?: number;
  /** не больше N г соли на 100 г */
  maxSalt?: number;
};

const COLUMNS = `p.barcode, p.name_ru, p.name_kk, p.name_en, p.brand, p.manufacturer, p.quantity,
  p.categories, p.ingredients_text, p.ingredients_lang, p.allergen_tags, p.trace_tags, p.image_front_url,
  p.energy_kcal_100g, p.proteins_100g, p.fat_100g, p.saturated_fat_100g, p.carbohydrates_100g,
  p.sugars_100g, p.fiber_100g, p.salt_100g, p.nutriscore, p.nova_group, p.is_halal, p.halal_cert,
  p.on_kz_shelf, p.source`;

export const PRODUCT_BY_BARCODE_SQL = `SELECT ${COLUMNS} FROM products p WHERE p.barcode = ?`;
export const PRODUCT_BY_HALAL_CERT_SQL = `SELECT ${COLUMNS} FROM products p WHERE p.halal_cert = ? ORDER BY p.kz_rank DESC`;

/**
 * Превращает пользовательский запрос в выражение FTS5: каждое слово ищется как начало слова.
 * Кавычки внутри слова экранируются удвоением — так FTS5 не примет ввод за оператор.
 * Пустой запрос даёт null: искать нечего.
 */
export function ftsQuery(input: string): string | null {
  const words = (input ?? '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0)
    .slice(0, 8)
    .map((word) => `"${word.replaceAll('"', '""')}"*`);
  return words.length ? words.join(' ') : null;
}

/**
 * Слова запроса: у каждого — варианты написания (само слово и, например, его русский перевод).
 * Товар подходит, если в нём есть хотя бы один вариант каждого слова.
 */
export type SearchTerms = string[][];

/** Слова строки поиска как термины без вариантов — для экрана «Поиск». */
export function termsOf(input: string): SearchTerms {
  return (input ?? '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0)
    .slice(0, 8)
    .map((word) => [word]);
}

/** Термины → выражение FTS5: варианты через OR, слова через явный AND. */
export function ftsMatch(terms: SearchTerms): string | null {
  const phrase = (word: string) => `"${word.replaceAll('"', '""')}"*`;
  const groups = terms
    .filter((group) => group.length)
    .map((group) => (group.length > 1 ? `(${group.map(phrase).join(' OR ')})` : phrase(group[0])));
  // Неявный AND в FTS5 работает только между фразами: рядом со скобкой без AND — ошибка синтаксиса.
  return groups.length ? groups.join(' AND ') : null;
}

/**
 * Собирает запрос поиска. Значения всегда идут параметрами, в SQL подставляются только «?».
 * `match` = null — без слов, только фильтры («всё халал на полке»): порядок по популярности в КЗ.
 */
export function buildSearchSql(
  match: string | null,
  filters: SearchFilters,
  limit: number,
): { sql: string; params: (string | number)[] } {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (match !== null) {
    where.push('products_fts MATCH ?');
    params.push(match);
  }
  const clauses = filterClauses(filters);
  where.push(...clauses.where);
  params.push(...clauses.params);

  params.push(limit);
  const condition = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const sql =
    match !== null
      ? `SELECT ${COLUMNS}
     FROM products_fts f JOIN products p ON p.barcode = f.barcode
     ${condition}
     ORDER BY p.kz_rank, bm25(products_fts)
     LIMIT ?`
      : `SELECT ${COLUMNS}
     FROM products p
     ${condition}
     ORDER BY p.kz_rank
     LIMIT ?`;
  return { sql, params };
}

// Где искать без FTS: названия, бренд и производитель одной строкой.
const HAYSTACK = `(coalesce(p.name_ru, '') || ' ' || coalesce(p.name_kk, '') || ' ' || coalesce(p.brand, '') || ' ' || coalesce(p.manufacturer, ''))`;

/** LIKE в SQLite не приравнивает строчные и заглавные кириллические буквы — перечисляем формы. */
const caseForms = (word: string) => {
  const lower = word.toLowerCase();
  return [lower, lower.charAt(0).toUpperCase() + lower.slice(1), lower.toUpperCase()];
};

/**
 * Тот же поиск без FTS5 — в веб-сборке SQLite этого модуля нет. Ищется подстрока в названиях,
 * бренде и производителе: медленнее, но на 13 тысячах строк незаметно. Слова в терминах —
 * только буквы и цифры, поэтому знаки % и _ сюда не попадают.
 */
export function buildLikeSearchSql(
  terms: SearchTerms | null,
  filters: SearchFilters,
  limit: number,
): { sql: string; params: (string | number)[] } {
  const where: string[] = [];
  const params: (string | number)[] = [];
  for (const group of terms ?? []) {
    const forms = [...new Set(group.flatMap(caseForms))];
    if (!forms.length) continue;
    where.push(`(${forms.map(() => `${HAYSTACK} LIKE ?`).join(' OR ')})`);
    params.push(...forms.map((form) => `%${form}%`));
  }
  const clauses = filterClauses(filters);
  where.push(...clauses.where);
  params.push(...clauses.params);

  params.push(limit);
  const condition = where.length ? `WHERE ${where.join(' AND ')}` : '';
  return { sql: `SELECT ${COLUMNS} FROM products p ${condition} ORDER BY p.kz_rank LIMIT ?`, params };
}

function filterClauses(filters: SearchFilters): { where: string[]; params: (string | number)[] } {
  const where: string[] = [];
  const params: (string | number)[] = [];
  if (filters.onKzShelf) where.push('p.on_kz_shelf = 1');
  if (filters.halal) where.push('p.is_halal = 1');
  if (filters.maxSugar != null) {
    where.push('(p.sugars_100g IS NULL OR p.sugars_100g <= ?)');
    params.push(filters.maxSugar);
  }
  if (filters.maxSalt != null) {
    where.push('(p.salt_100g IS NULL OR p.salt_100g <= ?)');
    params.push(filters.maxSalt);
  }
  const allergens = filters.withoutAllergens?.filter(Boolean) ?? [];
  if (allergens.length) {
    const holders = allergens.map(() => '?').join(', ');
    where.push(
      `NOT EXISTS (SELECT 1 FROM product_allergens a WHERE a.barcode = p.barcode AND a.allergen IN (${holders}))`,
    );
    params.push(...allergens);
  }
  return { where, params };
}

const tags = (value: string | null): string[] => (value ? value.split(',').filter(Boolean) : []);

// Именованные HTML-сущности, которые встречаются в текстах из магазинов (и немного соседних).
const ENTITIES: Record<string, string> = {
  quot: '"', amp: '&', apos: "'", lt: '<', gt: '>', nbsp: ' ', thinsp: ' ', ensp: ' ', emsp: ' ',
  mdash: '—', ndash: '–', dash: '‐', minus: '−', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”',
  bdquo: '„', lsquo: '‘', rsquo: '’', prime: '′', hellip: '…', bull: '•', middot: '·', deg: '°',
  sup1: '¹', sup2: '²', sup3: '³', frac12: '½', frac14: '¼', frac34: '¾', times: '×', divide: '÷',
  plusmn: '±', ge: '≥', le: '≤', micro: 'µ', beta: 'β', alpha: 'α', gamma: 'γ', reg: '®', copy: '©',
  trade: '™', euro: '€',
};

/**
 * В части названий и составов из интернет-магазинов остались HTML-сущности: «&quot;EPICA&quot;»,
 * «E575,&nbsp;E500». Показываем символы, а разбор состава получает нормальный текст.
 * Незнакомую сущность оставляем как есть — лучше видимый «мусор», чем пропавший кусок текста.
 */
export function decodeEntities<T extends string | null>(text: T): T {
  if (!text || !text.includes('&')) return text;
  return text.replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,7});/gi, (entity, code: string) => {
    const name = code.toLowerCase();
    if (name.startsWith('#')) {
      const point = name.startsWith('#x') ? parseInt(name.slice(2), 16) : Number(name.slice(1));
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    }
    return ENTITIES[name] ?? entity;
  }) as T;
}

/** Строка базы → товар в том же виде, в каком его отдаёт Open Food Facts. */
export function rowToProduct(row: ProductRow): CatalogProduct {
  const name: CatalogProduct['name'] = {};
  if (row.name_ru) name.ru = decodeEntities(row.name_ru);
  if (row.name_kk) name.kk = decodeEntities(row.name_kk);
  if (row.name_en) name.en = decodeEntities(row.name_en);

  return {
    barcode: row.barcode,
    name,
    brand: decodeEntities(row.brand),
    quantity: decodeEntities(row.quantity),
    ingredientsText: decodeEntities(row.ingredients_text),
    imageFrontUrl: row.image_front_url,
    allergenTags: tags(row.allergen_tags),
    traceTags: tags(row.trace_tags),
    manufacturer: decodeEntities(row.manufacturer),
    categories: decodeEntities(row.categories),
    ingredientsLang: row.ingredients_lang ?? 'und',
    nutriments: {
      energyKcal: row.energy_kcal_100g,
      proteins: row.proteins_100g,
      fat: row.fat_100g,
      saturatedFat: row.saturated_fat_100g,
      carbohydrates: row.carbohydrates_100g,
      sugars: row.sugars_100g,
      fiber: row.fiber_100g,
      salt: row.salt_100g,
    },
    nutriscore: row.nutriscore,
    novaGroup: row.nova_group,
    isHalal: row.is_halal === 1,
    halalCert: row.halal_cert,
    onKzShelf: row.on_kz_shelf === 1,
    source: row.source,
  };
}
