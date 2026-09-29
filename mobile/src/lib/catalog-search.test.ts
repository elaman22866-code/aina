// Поиск по каталогу двумя способами: FTS5 (телефон) и LIKE (веб-сборка SQLite без модуля fts5).
// Оба получают одни и те же термины — слова с вариантами написания.

import { existsSync } from 'node:fs';
import path from 'node:path';

import { answerLocally } from './assistant/local';
import { openTestCatalog, testContext } from './assistant/test-support';
import { createAssistantTools } from './assistant/tools';
import { buildLikeSearchSql, decodeEntities, ftsMatch, type ProductRow, rowToProduct, termsOf } from './catalog-queries';

describe('HTML-сущности в текстах каталога', () => {
  it('частые именованные и числовые', () => {
    expect(decodeEntities('Йогурт с киви &quot;EPICA&quot;')).toBe('Йогурт с киви "EPICA"');
    expect(decodeEntities('E575,&nbsp;E500ii &mdash; 2&sup2;')).toBe('E575, E500ii — 2²');
    expect(decodeEntities('&laquo;Рахат&raquo; &#39;x&#39; &#x41;')).toBe("«Рахат» 'x' A");
  });

  it('пусто и без амперсанда — как есть; незнакомое — не трогаем', () => {
    expect(decodeEntities(null)).toBeNull();
    expect(decodeEntities('')).toBe('');
    expect(decodeEntities('соль & перец')).toBe('соль & перец');
    expect(decodeEntities('&zzz; &#99999999;')).toBe('&zzz; &#99999999;');
  });
});

describe('термины поиска', () => {
  it('строка поиска — слово к слову', () => {
    expect(termsOf('молоко фуд')).toEqual([['молоко'], ['фуд']]);
    expect(termsOf('  !! ')).toEqual([]);
  });

  it('FTS5: варианты через OR, слова через явный AND', () => {
    expect(ftsMatch([['молоко'], ['фуд']])).toBe('"молоко"* AND "фуд"*');
    expect(ftsMatch([['шұжық', 'колбас']])).toBe('("шұжық"* OR "колбас"*)');
    expect(ftsMatch([['колбаса "NOT"']])).toBe('"колбаса ""NOT"""*');
    expect(ftsMatch([])).toBeNull();
  });

  it('LIKE: формы регистра для кириллицы, фильтры и лимит — параметрами', () => {
    const { sql, params } = buildLikeSearchSql([['колбас']], { halal: true }, 7);
    expect(sql).toContain('LIKE ?');
    expect(sql).toContain('p.is_halal = 1');
    expect(sql).not.toContain('products_fts');
    expect(params).toEqual(['%колбас%', '%Колбас%', '%КОЛБАС%', 7]);
  });
});

const CATALOG = path.join(__dirname, '../../assets/catalog.db');
const describeCatalog = existsSync(CATALOG) && openTestCatalog() ? describe : describe.skip;

describeCatalog('поиск без FTS5 на настоящем каталоге', () => {
  type Db = { prepare: (sql: string) => { all: (...p: unknown[]) => unknown[] } };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (p: string, o?: object) => Db };
  const db = new DatabaseSync(CATALOG, { readOnly: true });
  const like = (terms: string[][], filters = {}, limit = 10) => {
    const { sql, params } = buildLikeSearchSql(terms, filters, limit);
    return db.prepare(sql).all(...params) as ProductRow[];
  };

  it('после чтения в названиях и составах не остаётся частых HTML-сущностей', () => {
    const rows = db
      .prepare("SELECT * FROM products WHERE name_ru LIKE '%&%;%' OR ingredients_text LIKE '%&%;%' OR brand LIKE '%&%;%'")
      .all() as ProductRow[];
    expect(rows.length).toBeGreaterThan(100);
    for (const product of rows.map(rowToProduct)) {
      const text = [product.name.ru, product.brand, product.ingredientsText].join(' ');
      expect(text).not.toMatch(/&(quot|nbsp|mdash|ndash|laquo|raquo|lt|gt|#39);/);
    }
  });

  it('находит слово в начале названия и внутри него', () => {
    const rows = like([['шоколад']], {}, 30);
    expect(rows.length).toBeGreaterThan(10);
    const names = rows.map((r) => `${r.name_ru} ${r.name_kk}`.toLowerCase());
    expect(names.every((name) => name.includes('шоколад'))).toBe(true);
  });

  it('фильтры работают и без FTS', () => {
    const rows = like([['колбас', 'шұжық']], { halal: true, onKzShelf: true });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.is_halal === 1 && r.on_kz_shelf === 1)).toBe(true);
  });

  it('ассистент в браузере отвечает на все четыре подсказки', async () => {
    const tools = createAssistantTools(testContext(openTestCatalog({ engine: 'like' })!));
    for (const question of ['Шоколад без пальмового масла', 'Халал-колбаса в Казахстане', 'Сравни два йогурта']) {
      const answer = await answerLocally(question, tools, 'ru');
      expect(answer.products.length).toBeGreaterThan(0);
    }
    expect((await answerLocally('Что такое E621?', tools, 'ru')).text).toMatch(/глутамат натрия/);
  });
});
