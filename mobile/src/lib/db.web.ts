// Веб-версия локального хранилища. Metro подставляет этот файл вместо db.ts при запуске в браузере.
//
// expo-sqlite в вебе работает только на wasm-сборке SQLite и требует заголовков COOP/COEP,
// которых нет у dev-сервера, поэтому здесь простое хранилище в localStorage с тем же API.
// На телефоне (iOS, Android) используется db.ts: SQLite, в собственной сборке — с шифрованием.

import * as Crypto from 'expo-crypto';

import type { Lang } from '@/constants';

import type { DictionaryEntry, DictionaryExport, FavoriteRow, ProductCard, ScanRecord } from './types';

type CachedProduct = { card: ProductCard; lang: Lang; cachedAt: string };
type Store = {
  scans: ScanRecord[];
  products: CachedProduct[];
  favorites: FavoriteRow[];
  meta: Record<string, string>;
  dictionary: { kind: string; entry: DictionaryEntry }[];
};

const STORAGE_KEY = 'sostav.web.v1';
// favorites добавлено позже: у старых сохранений его нет, поэтому read() дополняет пустым списком.
const empty: Store = { scans: [], products: [], favorites: [], meta: {}, dictionary: [] };

let store: Store = read();

function read(): Store {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    return raw ? { ...empty, ...(JSON.parse(raw) as Store) } : { ...empty };
  } catch {
    return { ...empty };
  }
}

function write() {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // приватный режим браузера или переполнение — данные остаются только в памяти
  }
}

/** В вебе базы нет, но вызывающий код ждёт промис. */
export async function getDb(): Promise<null> {
  return null;
}

// ---------- история ----------

export async function saveScan(scan: Omit<ScanRecord, 'id' | 'synced' | 'scanned_at'> & { id?: string }) {
  const id = scan.id ?? Crypto.randomUUID();
  const record: ScanRecord = { ...scan, id, scanned_at: new Date().toISOString(), synced: false };
  store.scans = [record, ...store.scans.filter((s) => s.id !== id)];
  write();
  return id;
}

export async function listScans(limit = 200): Promise<ScanRecord[]> {
  return [...store.scans].sort((a, b) => b.scanned_at.localeCompare(a.scanned_at)).slice(0, limit);
}

export async function unsyncedScans(): Promise<ScanRecord[]> {
  return store.scans.filter((s) => !s.synced).slice(0, 500);
}

export async function markSynced(ids: string[]) {
  for (const scan of store.scans) if (ids.includes(scan.id)) scan.synced = true;
  write();
}

// ---------- кэш карточек ----------

export async function cacheCard(card: ProductCard, lang: Lang) {
  store.products = [
    { card, lang, cachedAt: new Date().toISOString() },
    ...store.products.filter((p) => p.card.id !== card.id),
  ];
  write();
}

export async function cachedCard(by: { id?: string; barcode?: string }): Promise<ProductCard | null> {
  // Как в SQLite-версии: по штрихкоду берём самую свежую карточку.
  const found = [...store.products]
    .sort((a, b) => b.cachedAt.localeCompare(a.cachedAt))
    .find((p) => (by.id ? p.card.id === by.id : !!by.barcode && p.card.barcode === by.barcode));
  return found?.card ?? null;
}

export async function searchCached(query: string, limit = 50): Promise<ProductCard[]> {
  const needle = query.toLocaleLowerCase().replaceAll('ё', 'е');
  const matches = (value: string | null) => !!value && value.toLocaleLowerCase().replaceAll('ё', 'е').includes(needle);
  return [...store.products]
    .sort((a, b) => b.cachedAt.localeCompare(a.cachedAt))
    .filter((p) => matches(p.card.name) || matches(p.card.brand) || matches(p.card.barcode))
    .slice(0, limit)
    .map((p) => p.card);
}

// ---------- словарь и метаданные ----------

export async function getMeta(key: string): Promise<string | null> {
  return store.meta[key] ?? null;
}

export async function setMeta(key: string, value: string) {
  store.meta[key] = value;
  write();
}

export async function replaceDictionary(data: DictionaryExport, etag: string) {
  store.dictionary = [
    ...data.additives.map((entry) => ({ kind: 'additive', entry })),
    ...data.ingredients.map((entry) => ({ kind: 'ingredient', entry })),
  ];
  store.meta.dictionary_etag = etag;
  store.meta.dictionary_version = data.version;
  store.meta.dictionary_count = String(data.additives.length + data.ingredients.length);
  write();
}

/** Используется только в режиме с сервером: словарь, скачанный вместо встроенного. */
export async function downloadedDictionaryRows(): Promise<{ kind: string; entry_json: string }[]> {
  return store.dictionary.map((row) => ({ kind: row.kind, entry_json: JSON.stringify(row.entry) }));
}

export async function wipeLocalData() {
  // Недавние запросы поиска (lib/recent-queries.ts) — тоже личное.
  const { 'search.recent': _recent, ...meta } = store.meta;
  store = { ...empty, meta, dictionary: store.dictionary };
  write();
}

// ---------- избранное ----------

export async function listFavoriteRows(): Promise<FavoriteRow[]> {
  return [...store.favorites].sort((a, b) => b.added_at.localeCompare(a.added_at));
}

export async function isFavorite(barcode: string): Promise<boolean> {
  return store.favorites.some((f) => f.barcode === barcode);
}

export async function addFavoriteRow(favorite: Omit<FavoriteRow, 'added_at' | 'synced'>): Promise<void> {
  store.favorites = [
    { ...favorite, added_at: new Date().toISOString(), synced: false },
    ...store.favorites.filter((f) => f.barcode !== favorite.barcode),
  ];
  write();
}

export async function removeFavoriteRow(barcode: string): Promise<void> {
  store.favorites = store.favorites.filter((f) => f.barcode !== barcode);
  write();
}

export async function unsyncedFavorites(): Promise<FavoriteRow[]> {
  return store.favorites.filter((f) => !f.synced);
}

export async function markFavoritesSynced(barcodes: string[]): Promise<void> {
  for (const favorite of store.favorites) if (barcodes.includes(favorite.barcode)) favorite.synced = true;
  write();
}
