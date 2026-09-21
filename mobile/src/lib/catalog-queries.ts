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

/** Собирает запрос поиска. Значения всегда идут параметрами, в SQL подставляются только «?». */
export function buildSearchSql(
  match: string,
  filters: SearchFilters,
  limit: number,
): { sql: string; params: (string | number)[] } {
  const where = ['products_fts MATCH ?'];
  const params: (string | number)[] = [match];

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

  params.push(limit);
  const sql = `SELECT ${COLUMNS}
     FROM products_fts f JOIN products p ON p.barcode = f.barcode
     WHERE ${where.join(' AND ')}
     ORDER BY p.kz_rank, bm25(products_fts)
     LIMIT ?`;
  return { sql, params };
}

const tags = (value: string | null): string[] => (value ? value.split(',').filter(Boolean) : []);

/** Строка базы → товар в том же виде, в каком его отдаёт Open Food Facts. */
export function rowToProduct(row: ProductRow): CatalogProduct {
  const name: CatalogProduct['name'] = {};
  if (row.name_ru) name.ru = row.name_ru;
  if (row.name_kk) name.kk = row.name_kk;
  if (row.name_en) name.en = row.name_en;

  return {
    barcode: row.barcode,
    name,
    brand: row.brand,
    quantity: row.quantity,
    ingredientsText: row.ingredients_text,
    imageFrontUrl: row.image_front_url,
    allergenTags: tags(row.allergen_tags),
    traceTags: tags(row.trace_tags),
    manufacturer: row.manufacturer,
    categories: row.categories,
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
