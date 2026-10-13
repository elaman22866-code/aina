// Офлайн-каталог товаров Казахстана: 14 914 товаров с составом прямо в сборке.
// Файл assets/catalog.db собирается скриптом kz-food-db/export_mobile_catalog.py
// (`npm run catalog`); схема таблиц описана там же.
//
// Ассет только читается: при первом запуске expo-sqlite копирует его в каталог приложения,
// дальше запросы идут к копии. Повторная копия делается, только когда в сборке каталог новее
// установленного: скачанный из облака свежий каталог (catalog-update.ts) вшитый не затирает.

import * as SQLite from 'expo-sqlite';

import { normalizeBarcode } from './barcode';
import { applyPendingCatalog, checkCatalogUpdate } from './catalog-update';
import { isNewerCatalog } from './catalog-version';
import type { OffProduct } from './off';
import type { Nutriments } from './types';
import {
  buildLikeSearchSql,
  buildSearchSql,
  decodeEntities,
  ftsMatch,
  type ProductRow,
  PRODUCT_BY_BARCODE_SQL,
  PRODUCT_BY_HALAL_CERT_SQL,
  rowToProduct,
  type SearchFilters,
  type SearchTerms,
  termsOf,
} from './catalog-queries';

// Metro отдаёт .db как ассет (assetExts в metro.config.js), require возвращает его идентификатор.
const CATALOG_ASSET = require('../../assets/catalog.db');
const CATALOG_VERSION = require('../../assets/catalog-version.json') as {
  version: string;
  count: number;
  license: string;
};

export const CATALOG_INFO = CATALOG_VERSION;

const DB_NAME = 'catalog.db';

export type CatalogProduct = OffProduct & {
  manufacturer: string | null;
  categories: string | null;
  ingredientsLang: string;
  nutriments: Nutriments;
  nutriscore: string | null;
  novaGroup: number | null;
  isHalal: boolean;
  halalCert: string | null;
  onKzShelf: boolean;
  source: string | null;
};

export type CatalogSummary = {
  barcode: string;
  name: string | null;
  brand: string | null;
  quantity: string | null;
  imageFrontUrl: string | null;
  nutriscore: string | null;
  novaGroup: number | null;
  onKzShelf: boolean;
};

let dbPromise: Promise<SQLite.SQLiteDatabase | null> | null = null;

/** База каталога. null — ассет не удалось открыть; вызывающий код работает дальше без каталога. */
export function getCatalogDb(): Promise<SQLite.SQLiteDatabase | null> {
  dbPromise ??= openCatalog().catch((error) => {
    console.warn('Каталог товаров недоступен:', error);
    return null;
  });
  return dbPromise;
}

let installedVersion: string | null = null;

async function openCatalog(): Promise<SQLite.SQLiteDatabase> {
  await applyPendingCatalog(DB_NAME);
  await SQLite.importDatabaseFromAssetAsync(DB_NAME, { assetId: CATALOG_ASSET });
  let db = await SQLite.openDatabaseAsync(DB_NAME);

  // В сборке каталог новее установленного — копия на устройстве устарела, перезаписываем её.
  const installed = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'version'");
  installedVersion = installed?.value ?? null;
  if (isNewerCatalog(CATALOG_VERSION.version, installedVersion)) {
    await db.closeAsync();
    await SQLite.importDatabaseFromAssetAsync(DB_NAME, { assetId: CATALOG_ASSET, forceOverwrite: true });
    db = await SQLite.openDatabaseAsync(DB_NAME);
    installedVersion = CATALOG_VERSION.version;
  }
  return db;
}

/** Версия каталога, с которой работает приложение (вшитая или скачанная); null — каталог не открыт. */
export async function catalogVersion(): Promise<string | null> {
  return (await getCatalogDb()) ? installedVersion : null;
}

/** Проверка свежего каталога в облаке — после того как установленный открыт. Ошибки молча. */
export async function updateCatalogInBackground(): Promise<void> {
  await checkCatalogUpdate(await catalogVersion()).catch((error) => {
    if (__DEV__) console.warn('[catalog] обновление не проверено:', error);
  });
}

/** Товар из вшитого каталога по штрихкоду. null — такого штрихкода в каталоге нет. */
export async function catalogProduct(barcode: string): Promise<CatalogProduct | null> {
  const db = await getCatalogDb();
  if (!db) return null;
  const normalized = normalizeBarcode(barcode) ?? barcode;
  const row = await db.getFirstAsync<ProductRow>(PRODUCT_BY_BARCODE_SQL, normalized);
  return row ? rowToProduct(row) : null;
}

// В веб-сборке SQLite нет модуля FTS5 («no such module: fts5»): там поиск идёт через LIKE.
// На телефоне FTS5 есть, и этот флаг никогда не взводится.
let ftsMissing = false;

async function findRows(
  db: SQLite.SQLiteDatabase,
  terms: SearchTerms | null,
  filters: SearchFilters,
  limit: number,
): Promise<ProductRow[]> {
  const match = terms ? ftsMatch(terms) : null;
  if (!ftsMissing || match === null) {
    try {
      const { sql, params } = buildSearchSql(match, filters, limit);
      return await db.getAllAsync<ProductRow>(sql, params);
    } catch (error) {
      if (!/fts5/i.test(String(error))) throw error;
      ftsMissing = true;
    }
  }
  const { sql, params } = buildLikeSearchSql(terms, filters, limit);
  return db.getAllAsync<ProductRow>(sql, params);
}

/** Поиск по названию, бренду и производителю. Пустой запрос — пустой результат. */
export function searchCatalog(query: string, filters: SearchFilters = {}, limit = 30): Promise<CatalogSummary[]> {
  return searchCatalogTerms(termsOf(query), filters, limit);
}

/**
 * Тот же поиск по готовым терминам: группа — варианты через OR, группы между собой — через AND.
 * Так устроены категории «Главной»: одна группа корней «молоч / кефир / йогурт / …».
 */
export async function searchCatalogTerms(
  terms: SearchTerms,
  filters: SearchFilters = {},
  limit = 30,
): Promise<CatalogSummary[]> {
  if (!terms.length) return [];
  const db = await getCatalogDb();
  if (!db) return [];
  const rows = await findRows(db, terms, filters, limit);
  return rows.map((row) => ({
    barcode: row.barcode,
    name: decodeEntities(row.name_ru ?? row.name_kk ?? row.name_en),
    brand: decodeEntities(row.brand),
    quantity: row.quantity,
    imageFrontUrl: row.image_front_url,
    nutriscore: row.nutriscore,
    novaGroup: row.nova_group,
    onKzShelf: row.on_kz_shelf === 1,
  }));
}

/**
 * Поиск для инструментов ассистента: слова с вариантами (null — только фильтры),
 * товары целиком — по ним дальше разбирается состав.
 */
export async function catalogSearchProducts(
  terms: SearchTerms | null,
  filters: SearchFilters,
  limit: number,
): Promise<CatalogProduct[]> {
  const db = await getCatalogDb();
  if (!db) return [];
  return (await findRows(db, terms, filters, limit)).map(rowToProduct);
}

/** Свидетельства Halal Damu, встречающиеся в каталоге, и сколько товаров у марки каждого. */
export async function catalogHalalCertificates(): Promise<{ cert: string; count: number }[]> {
  const db = await getCatalogDb();
  if (!db) return [];
  return db.getAllAsync<{ cert: string; count: number }>(
    "SELECT halal_cert AS cert, COUNT(*) AS count FROM products WHERE halal_cert IS NOT NULL AND halal_cert <> '' GROUP BY halal_cert ORDER BY count DESC",
  );
}

/** Товары каталога, чья марка указана в этом свидетельстве. */
export async function catalogProductsByHalalCert(cert: string, limit = 60): Promise<CatalogProduct[]> {
  const db = await getCatalogDb();
  if (!db) return [];
  const rows = await db.getAllAsync<ProductRow>(`${PRODUCT_BY_HALAL_CERT_SQL} LIMIT ?`, cert, limit);
  return rows.map(rowToProduct);
}

const imageCache = new Map<string, string | null>();

/**
 * Ссылка на фото товара по штрихкоду — для миниатюр в истории и избранном, где сохранено только
 * название. Один короткий запрос, ответ запоминается: список прокручивают туда-обратно.
 */
export async function catalogImageUrl(barcode: string): Promise<string | null> {
  const key = normalizeBarcode(barcode) ?? barcode;
  if (imageCache.has(key)) return imageCache.get(key)!;
  const db = await getCatalogDb();
  if (!db) return null;
  const row = await db.getFirstAsync<{ image_front_url: string | null }>(
    'SELECT image_front_url FROM products WHERE barcode = ?',
    key,
  );
  const url = row?.image_front_url ?? null;
  imageCache.set(key, url);
  return url;
}

/** Е-добавки товара с уровнем риска — как их посчитал конвейер kz-food-db. */
export async function catalogAdditives(barcode: string) {
  const db = await getCatalogDb();
  if (!db) return [];
  return db.getAllAsync<{ e_code: string; name_ru: string | null; risk: string | null }>(
    'SELECT e_code, name_ru, risk FROM product_additives WHERE barcode = ? ORDER BY e_code',
    normalizeBarcode(barcode) ?? barcode,
  );
}

export type StorePage = {
  /** Магазин как в базе: arbuz.kz, galmart.kz, b2bcompany.kz */
  store: string;
  url: string;
  /** Когда страницу видели (ГГГГ-ММ-ДД) */
  seenAt: string | null;
};

/**
 * Где товар продавался: страницы на сайтах магазинов Казахстана. В каталогах старше 12.10.2026 таблицы
 * нет — тогда просто пусто.
 */
export async function catalogStores(barcode: string): Promise<StorePage[]> {
  const db = await getCatalogDb();
  if (!db) return [];
  try {
    const rows = await db.getAllAsync<{ store: string; url: string; seen_at: string | null }>(
      'SELECT store, url, seen_at FROM product_stores WHERE barcode = ? ORDER BY store',
      normalizeBarcode(barcode) ?? barcode,
    );
    return rows.map((row) => ({ store: row.store, url: row.url, seenAt: row.seen_at }));
  } catch {
    return [];
  }
}

export type { SearchFilters, SearchTerms };
