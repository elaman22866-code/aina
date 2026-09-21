// Проверка запросов на настоящем каталоге: тот же SQL, что выполняет приложение,
// прогоняется по assets/catalog.db через встроенный в Node SQLite.
// Если каталога нет (он не хранится в git — `npm run catalog`), тесты пропускаются.

import { existsSync } from 'node:fs';
import path from 'node:path';

import { buildSearchSql, ftsQuery, type ProductRow, PRODUCT_BY_BARCODE_SQL, rowToProduct } from './catalog-queries';

const CATALOG = path.join(__dirname, '../../assets/catalog.db');

type Db = { prepare: (sql: string) => { get: (...p: unknown[]) => unknown; all: (...p: unknown[]) => unknown[] } };

function openCatalog(): Db | null {
  if (!existsSync(CATALOG)) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (p: string, o?: object) => Db };
    return new DatabaseSync(CATALOG, { readOnly: true });
  } catch {
    return null; // старый Node без node:sqlite — проверим на устройстве
  }
}

const db = openCatalog();
const describeCatalog = db ? describe : describe.skip;

describeCatalog('каталог товаров (assets/catalog.db)', () => {
  const search = (query: string, filters = {}, limit = 5) => {
    const { sql, params } = buildSearchSql(ftsQuery(query)!, filters, limit);
    return db!.prepare(sql).all(...params) as ProductRow[];
  };

  it('в базе есть товары, добавки и аллергены', () => {
    const counts = db!.prepare(
      `SELECT (SELECT count(*) FROM products) AS products,
              (SELECT count(*) FROM product_additives) AS additives,
              (SELECT count(*) FROM product_allergens) AS allergens`,
    ).get() as { products: number; additives: number; allergens: number };
    expect(counts.products).toBeGreaterThan(1000);
    expect(counts.additives).toBeGreaterThan(1000);
    expect(counts.allergens).toBeGreaterThan(100);
  });

  it('находит товар по штрихкоду и отдаёт состав', () => {
    const sample = db!.prepare(
      "SELECT barcode FROM products WHERE ingredients_text IS NOT NULL AND name_ru IS NOT NULL LIMIT 1",
    ).get() as { barcode: string };
    const row = db!.prepare(PRODUCT_BY_BARCODE_SQL).get(sample.barcode) as ProductRow;
    const product = rowToProduct(row);
    expect(product.barcode).toBe(sample.barcode);
    expect(product.ingredientsText).toBeTruthy();
    expect(product.name.ru).toBeTruthy();
  });

  it('неизвестный штрихкод — пусто, а не случайный товар', () => {
    expect(db!.prepare(PRODUCT_BY_BARCODE_SQL).get('0000000000000')).toBeUndefined();
  });

  it('ищет по названию на русском и на казахском', () => {
    expect(search('молоко').length).toBeGreaterThan(0);
    expect(search('сүт').length).toBeGreaterThan(0);
  });

  it('ищет по началу слова: «шокол» находит шоколад', () => {
    const rows = search('шокол', {}, 3);
    expect(rows.length).toBeGreaterThan(0);
    const names = rows.map((r) => (r.name_ru ?? '').toLowerCase());
    expect(names.some((n) => n.includes('шокол'))).toBe(true);
  });

  it('фильтр «на полке в Казахстане» не пропускает остальные товары', () => {
    const rows = search('молоко', { onKzShelf: true }, 10);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.on_kz_shelf === 1)).toBe(true);
  });

  it('исключение аллергена убирает именно те товары, где он отмечен', () => {
    // Метки аллергенов есть не у всех товаров, поэтому берём заведомо помеченный
    // и проверяем, что фильтр убирает из выдачи именно его.
    const sample = db!.prepare(
      `SELECT p.barcode, p.name_ru FROM product_allergens a JOIN products p ON p.barcode = a.barcode
       WHERE a.allergen = 'milk' AND p.name_ru IS NOT NULL LIMIT 1`,
    ).get() as { barcode: string; name_ru: string };

    const found = search(sample.name_ru, {}, 50).map((r) => r.barcode);
    const filtered = search(sample.name_ru, { withoutAllergens: ['milk'] }, 50).map((r) => r.barcode);
    expect(found).toContain(sample.barcode);
    expect(filtered).not.toContain(sample.barcode);
  });

  it('ничего не находит по бессмысленному запросу', () => {
    expect(search('щщщжжщ').length).toBe(0);
  });
});
