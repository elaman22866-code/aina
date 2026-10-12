// Обновление офлайн-каталога без новой сборки. Раз в сутки приложение смотрит catalog-version.json
// рядом с каталогом в облаке (адрес — catalogBaseUrl); если там каталог новее установленного, скачивает
// catalog.db в отдельный файл и проверяет его. Подменяется каталог при следующем запуске, до открытия
// базы (applyPendingCatalog): на ходу под запросами файл не меняем.

import { File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { SUPABASE_URL } from '@/constants';

import { catalogBaseUrl, isNewerCatalog } from './catalog-version';
import { getMeta, setMeta } from './db';

const PENDING = 'catalog-next.db';
const CHECKED_KEY = 'catalog.checkedAt';
const CHECK_EVERY_MS = 24 * 60 * 60 * 1000;
/** Каталог меньше этого — оборванная загрузка или чужой файл. */
const MIN_PRODUCTS = 1000;

const BASE_URL = catalogBaseUrl(process.env.EXPO_PUBLIC_CATALOG_URL, SUPABASE_URL);

const pendingFile = () => new File(SQLite.defaultDatabaseDirectory, PENDING);

/**
 * Скачанный каталог встаёт на место установленного. Вызывается до открытия базы каталога;
 * не вышло — скачанный файл удаляется, работает прежний.
 */
export async function applyPendingCatalog(dbName: string): Promise<void> {
  if (Platform.OS === 'web') return;
  const pending = pendingFile();
  if (!pending.exists) return;
  try {
    await SQLite.deleteDatabaseAsync(dbName).catch(() => {});
    pending.rename(dbName);
  } catch (error) {
    if (__DEV__) console.warn('[catalog] скачанный каталог не встал на место:', error);
    try {
      pending.delete();
    } catch {
      // файла уже нет
    }
  }
}

/**
 * Проверка обновления: не чаще раза в сутки, без ошибок наружу. `downloaded` — новый каталог скачан
 * и проверен, заработает со следующего запуска.
 */
export async function checkCatalogUpdate(installed: string | null, now = Date.now()): Promise<'skipped' | 'none' | 'downloaded'> {
  if (Platform.OS === 'web' || !BASE_URL) return 'skipped';
  const last = Number(await getMeta(CHECKED_KEY).catch(() => null)) || 0;
  if (now - last < CHECK_EVERY_MS) return 'skipped';
  await setMeta(CHECKED_KEY, String(now)).catch(() => {});

  const response = await fetch(`${BASE_URL}catalog-version.json`, { headers: { 'cache-control': 'no-cache' } });
  if (!response.ok) return 'none';
  const remote = (await response.json()) as { version?: unknown; count?: unknown };
  if (typeof remote.version !== 'string' || !isNewerCatalog(remote.version, installed)) return 'none';

  const pending = pendingFile();
  if (pending.exists) pending.delete();
  await File.downloadFileAsync(`${BASE_URL}catalog.db`, pending, { idempotent: true });

  // Тот ли это каталог и целый ли он: версия совпадает с объявленной, товаров не меньше порога.
  let ok = false;
  try {
    const db = await SQLite.openDatabaseAsync(PENDING);
    try {
      const version = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'version'");
      const count = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM products');
      ok = version?.value === remote.version && (count?.n ?? 0) >= MIN_PRODUCTS;
    } finally {
      await db.closeAsync();
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    if (pending.exists) pending.delete();
    return 'none';
  }
  if (__DEV__) console.log(`[catalog] скачан каталог ${remote.version}, заработает со следующего запуска`);
  return 'downloaded';
}
