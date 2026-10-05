// Категории «Главной»: каждая плитка показывает живую подборку, а не пустой экран, и находит
// то, что обещает её подпись, — по типу товара, а не по упоминанию в составе.

import { existsSync } from 'node:fs';
import path from 'node:path';

import { CATEGORIES, categoryByKey, headWords, matchesCategory } from './categories';
import { buildSearchSql, ftsMatch, type ProductRow } from './catalog-queries';

describe('категории: устройство', () => {
  it('ключи и подписи не повторяются, у каждой одна группа корней', () => {
    expect(new Set(CATEGORIES.map((c) => c.key)).size).toBe(CATEGORIES.length);
    expect(new Set(CATEGORIES.map((c) => c.label)).size).toBe(CATEGORIES.length);
    for (const category of CATEGORIES) {
      expect(category.terms).toHaveLength(1);
      expect(ftsMatch(category.terms)).toMatch(/^\(".+"\* OR /);
    }
  });

  it('соседние плитки разного цвета', () => {
    CATEGORIES.slice(1).forEach((category, index) => expect(category.tint).not.toBe(CATEGORIES[index].tint));
  });
});

describe('тип товара по названию', () => {
  it('головное слово — первое; после прилагательного — и второе; служебное «Дисконт» пропускается', () => {
    expect(headWords('Колбаса Брест молочная вареная, 400 г')).toEqual(['колбаса']);
    expect(headWords('Жевательные конфеты Skittles')).toEqual(['жевательные', 'конфеты']);
    expect(headWords('Дисконт: Хлеб Беккер Бездрожжевой')).toEqual(['хлеб']);
    expect(headWords('Йогурт «Эпика»')).toEqual(['иогурт']);
    expect(headWords('  ')).toEqual([]);
  });

  it.each([
    ['dairy', 'Сыр плавленый Айс сливочный 45% 180г', true],
    ['dairy', 'Колбаса Брест молочная вареная, 400 г', false],
    ['dairy', 'Пирожное бисквитное с молочной начинкой', false],
    ['dairy', 'Сырокопчёная колбаса Брауншвейгская', false],
    ['dairy', 'Молочный шоколад Milka', false],
    ['sweets', 'Молочный шоколад Milka', true],
    ['sweets', 'Жевательные конфеты Skittles Кисломикс', true],
    ['sweets', 'Тортилья Aly из цельнозерновой муки', false],
    ['drinks', 'Кофейный напиток Jacobs Milka 3в1', true],
    ['drinks', 'Резинка жевательная Orbit сочный арбуз', false],
    ['sauces', 'Казахстанский кетчуп', true],
    ['sauces', 'Лапша Big Bon говядина и томатный соус', false],
    ['kids', 'Сосиски Беккер детские вареные, 290 г', true],
  ] as const)('%s: «%s» → %s', (key, name, expected) => {
    expect(matchesCategory(categoryByKey(key), name)).toBe(expected);
  });
});

const CATALOG = path.join(__dirname, '../../assets/catalog.db');
type Db = { prepare: (sql: string) => { all: (...p: unknown[]) => unknown[] } };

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

(db ? describe : describe.skip)('категории на настоящем каталоге (assets/catalog.db)', () => {
  // Как searchCategory в products.ts: кандидаты по корням через FTS, затем тип товара по названию.
  const pick = (key: Parameters<typeof categoryByKey>[0]) => {
    const category = categoryByKey(key);
    const { sql, params } = buildSearchSql(ftsMatch(category.terms), {}, 400);
    const rows = db!.prepare(sql).all(...params) as ProductRow[];
    return rows.filter((row) => matchesCategory(category, row.name_ru ?? row.name_kk ?? row.name_en)).slice(0, 40);
  };

  it.each(CATEGORIES.map((c) => c.key))('%s: подборка не меньше 15 товаров', (key) => {
    expect(pick(key).length).toBeGreaterThanOrEqual(15);
  });

  it('в молочном нет колбас и сладостей, в напитках — жвачки', () => {
    const dairy = pick('dairy').map((r) => (r.name_ru ?? '').toLowerCase());
    expect(dairy.some((name) => /^(колбас|пирожн|шоколад)/.test(name))).toBe(false);
    const drinks = pick('drinks').map((r) => (r.name_ru ?? '').toLowerCase());
    expect(drinks.some((name) => name.includes('жеватель'))).toBe(false);
  });
});
