// Каталог и словарь для тестов ассистента: тот же SQL, что выполняет приложение, прогоняется
// по assets/catalog.db через встроенный в Node SQLite. Нет каталога (он не хранится в git,
// `npm run catalog`) или старый Node — openTestCatalog() вернёт null, и тесты пропустятся.

import { existsSync } from 'node:fs';
import path from 'node:path';

import dictionary from '../../../assets/dictionary.json';
import { Lexicon } from '../analysis';
import {
  buildLikeSearchSql,
  buildSearchSql,
  ftsMatch,
  PRODUCT_BY_BARCODE_SQL,
  type ProductRow,
  rowToProduct,
} from '../catalog-queries';
import type { FitProfile } from '../fit';
import type { DictionaryExport } from '../types';
import type { CatalogPort, ToolContext } from './tools';

export const DICTIONARY = dictionary as DictionaryExport;
export const LEXICON = Lexicon.fromExport(DICTIONARY);
export const NO_PROFILE: FitProfile = { allergens: [], diets: [], avoid: [] };

type Db = { prepare: (sql: string) => { get: (...p: unknown[]) => unknown; all: (...p: unknown[]) => unknown[] } };

/**
 * `engine: 'like'` — поиск без FTS5, как в веб-сборке приложения (catalog.ts переключается
 * на него сам, когда SQLite не знает модуля fts5).
 */
export function openTestCatalog({ engine = 'fts' }: { engine?: 'fts' | 'like' } = {}): CatalogPort | null {
  const file = path.join(__dirname, '../../../assets/catalog.db');
  if (!existsSync(file)) return null;
  let db: Db;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (p: string, o?: object) => Db };
    db = new DatabaseSync(file, { readOnly: true });
  } catch {
    return null;
  }
  return {
    async search(terms, filters, limit) {
      const { sql, params } =
        engine === 'fts'
          ? buildSearchSql(terms ? ftsMatch(terms) : null, filters, limit)
          : buildLikeSearchSql(terms, filters, limit);
      return (db.prepare(sql).all(...params) as ProductRow[]).map(rowToProduct);
    },
    async product(barcode) {
      const row = db.prepare(PRODUCT_BY_BARCODE_SQL).get(barcode) as ProductRow | undefined;
      return row ? rowToProduct(row) : null;
    },
  };
}

export function testContext(catalog: CatalogPort, over: Partial<ToolContext> = {}): ToolContext {
  return { lang: 'ru', profile: NO_PROFILE, catalog, lexicon: LEXICON, dictionary: DICTIONARY, ...over };
}
