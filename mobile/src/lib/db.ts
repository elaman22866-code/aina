import * as Crypto from 'expo-crypto';
import * as SecureStore from './secure-storage';
import * as SQLite from 'expo-sqlite';

import type { Lang } from '@/constants';

import { IS_EXPO_GO } from './runtime';

import type { DictionaryExport, FavoriteRow, ProductCard, ScanRecord } from './types';

// Локальная база зашифрована SQLCipher (плагин expo-sqlite, useSQLCipher в app.json).
// Ключ генерируется на устройстве и лежит в Keychain / Android Keystore через SecureStore.
const DB_NAME = 'sostav.db';
const KEY_NAME = 'sostav.db_key';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function databaseKey(): Promise<string> {
  let key = await SecureStore.getItemAsync(KEY_NAME);
  if (!key) {
    const bytes = await Crypto.getRandomBytesAsync(32);
    key = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY_NAME, key);
  }
  return key;
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  dbPromise ??= (async () => {
    const db = await SQLite.openDatabaseAsync(DB_NAME);
    // В Expo Go сборка SQLite без SQLCipher: база не шифруется, о чём сказано в профиле.
    if (!IS_EXPO_GO) {
      // Ключ — 64 hex-символа, сгенерированных нами: подстановка в PRAGMA безопасна.
      await db.execAsync(`PRAGMA key = "x'${await databaseKey()}'"`);
    }
    await db.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS scans (
        id TEXT PRIMARY KEY NOT NULL,
        mode TEXT NOT NULL,
        barcode TEXT,
        product_id TEXT,
        submission_id TEXT,
        name TEXT,
        score INTEGER,
        risk TEXT,
        recognition_ms INTEGER,
        scanned_at TEXT NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS scans_time ON scans (scanned_at DESC);
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY NOT NULL,
        barcode TEXT,
        name TEXT,
        brand TEXT,
        lang TEXT NOT NULL,
        card_json TEXT NOT NULL,
        cached_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS products_barcode ON products (barcode);
      CREATE TABLE IF NOT EXISTS dictionary (
        kind TEXT NOT NULL,
        id INTEGER NOT NULL,
        key TEXT NOT NULL,
        entry_json TEXT NOT NULL,
        PRIMARY KEY (kind, id)
      );
      CREATE INDEX IF NOT EXISTS dictionary_key ON dictionary (key);
      CREATE TABLE IF NOT EXISTS favorites (
        barcode TEXT PRIMARY KEY NOT NULL,
        product_id TEXT,
        name TEXT,
        score INTEGER,
        risk TEXT,
        added_at TEXT NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    `);
    return db;
  })();
  return dbPromise;
}

// ---------- история ----------

type ScanRow = Omit<ScanRecord, 'synced'> & { synced: number };

export async function saveScan(scan: Omit<ScanRecord, 'id' | 'synced' | 'scanned_at'> & { id?: string }) {
  const db = await getDb();
  const id = scan.id ?? Crypto.randomUUID();
  await db.runAsync(
    `INSERT INTO scans (id, mode, barcode, product_id, submission_id, name, score, risk, recognition_ms, scanned_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
     ON CONFLICT(id) DO UPDATE SET product_id = excluded.product_id, name = excluded.name,
       score = excluded.score, risk = excluded.risk, synced = 0`,
    id,
    scan.mode,
    scan.barcode,
    scan.product_id,
    scan.submission_id,
    scan.name,
    scan.score,
    scan.risk,
    scan.recognition_ms,
    new Date().toISOString(),
  );
  return id;
}

export async function listScans(limit = 200): Promise<ScanRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ScanRow>('SELECT * FROM scans ORDER BY scanned_at DESC LIMIT ?', limit);
  return rows.map((r) => ({ ...r, synced: r.synced === 1 }));
}

export async function unsyncedScans(): Promise<ScanRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ScanRow>('SELECT * FROM scans WHERE synced = 0 LIMIT 500');
  return rows.map((r) => ({ ...r, synced: false }));
}

export async function markSynced(ids: string[]) {
  if (!ids.length) return;
  const db = await getDb();
  await db.runAsync(`UPDATE scans SET synced = 1 WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
}

// ---------- кэш карточек ----------

export async function cacheCard(card: ProductCard, lang: Lang) {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO products (id, barcode, name, brand, lang, card_json, cached_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    card.id,
    card.barcode,
    card.name,
    card.brand,
    lang,
    JSON.stringify(card),
    new Date().toISOString(),
  );
}

export async function cachedCard(by: { id?: string; barcode?: string }): Promise<ProductCard | null> {
  const db = await getDb();
  // По штрихкоду может быть и карточка OFF, и своя сохранённая: берём самую свежую.
  const row = by.id
    ? await db.getFirstAsync<{ card_json: string }>('SELECT card_json FROM products WHERE id = ?', by.id)
    : await db.getFirstAsync<{ card_json: string }>(
        'SELECT card_json FROM products WHERE barcode = ? ORDER BY cached_at DESC',
        by.barcode ?? '',
      );
  return row ? (JSON.parse(row.card_json) as ProductCard) : null;
}

const SEARCH_SCAN_LIMIT = 5000;

export async function searchCached(query: string, limit = 50): Promise<ProductCard[]> {
  const db = await getDb();
  // lower() в SQLite не знает кириллицу, поэтому фильтруем в JS: сохранённых карточек немного.
  const rows = await db.getAllAsync<{ barcode: string | null; name: string | null; brand: string | null; card_json: string }>(
    'SELECT barcode, name, brand, card_json FROM products ORDER BY cached_at DESC LIMIT ?',
    SEARCH_SCAN_LIMIT,
  );
  const needle = query.toLocaleLowerCase().replaceAll('ё', 'е');
  const matches = (value: string | null) => !!value && value.toLocaleLowerCase().replaceAll('ё', 'е').includes(needle);
  return rows
    .filter((r) => matches(r.name) || matches(r.brand) || matches(r.barcode))
    .slice(0, limit)
    .map((r) => JSON.parse(r.card_json) as ProductCard);
}

// ---------- офлайн-словарь ----------

export async function getMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string) {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', key, value);
}

export async function replaceDictionary(data: DictionaryExport, etag: string) {
  const db = await getDb();
  await db.withExclusiveTransactionAsync(async (tx) => {
    await tx.runAsync('DELETE FROM dictionary');
    const insert = await tx.prepareAsync('INSERT INTO dictionary (kind, id, key, entry_json) VALUES (?, ?, ?, ?)');
    try {
      for (const [kind, entries] of [
        ['additive', data.additives],
        ['ingredient', data.ingredients],
      ] as const) {
        for (const entry of entries) {
          await insert.executeAsync(kind, entry.id, entry.key.toUpperCase(), JSON.stringify(entry));
        }
      }
    } finally {
      await insert.finalizeAsync();
    }
    await tx.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', 'dictionary_etag', etag);
    await tx.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', 'dictionary_version', data.version);
    await tx.runAsync(
      'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
      'dictionary_count',
      String(data.additives.length + data.ingredients.length),
    );
  });
}

/** Используется только в режиме с сервером: словарь, скачанный вместо встроенного. */
export async function downloadedDictionaryRows(): Promise<{ kind: string; entry_json: string }[]> {
  const db = await getDb();
  return db.getAllAsync<{ kind: string; entry_json: string }>('SELECT kind, entry_json FROM dictionary ORDER BY kind, id');
}

export async function wipeLocalData() {
  const db = await getDb();
  await db.execAsync('DELETE FROM scans; DELETE FROM products; DELETE FROM favorites;');
  // Недавние запросы поиска (lib/recent-queries.ts) — тоже личное.
  await db.runAsync('DELETE FROM meta WHERE key = ?', 'search.recent');
}

// ---------- избранное ----------

// Избранное живёт на телефоне и работает без аккаунта; при входе уезжает в облако.
type FavoriteDbRow = Omit<FavoriteRow, 'synced'> & { synced: number };

export async function listFavoriteRows(): Promise<FavoriteRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<FavoriteDbRow>('SELECT * FROM favorites ORDER BY added_at DESC');
  return rows.map((r) => ({ ...r, synced: r.synced === 1 }));
}

export async function isFavorite(barcode: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ barcode: string }>('SELECT barcode FROM favorites WHERE barcode = ?', barcode);
  return row !== null;
}

export async function addFavoriteRow(favorite: Omit<FavoriteRow, 'added_at' | 'synced'>): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO favorites (barcode, product_id, name, score, risk, added_at, synced)
     VALUES (?, ?, ?, ?, ?, ?, 0)`,
    favorite.barcode,
    favorite.product_id,
    favorite.name,
    favorite.score,
    favorite.risk,
    new Date().toISOString(),
  );
}

export async function removeFavoriteRow(barcode: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM favorites WHERE barcode = ?', barcode);
}

export async function unsyncedFavorites(): Promise<FavoriteRow[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<FavoriteDbRow>('SELECT * FROM favorites WHERE synced = 0');
  return rows.map((r) => ({ ...r, synced: false }));
}

export async function markFavoritesSynced(barcodes: string[]): Promise<void> {
  if (!barcodes.length) return;
  const db = await getDb();
  await db.runAsync(
    `UPDATE favorites SET synced = 1 WHERE barcode IN (${barcodes.map(() => '?').join(',')})`,
    ...barcodes,
  );
}
