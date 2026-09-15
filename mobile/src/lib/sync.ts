import { SERVER_ENABLED } from '@/constants';

import { fetchDictionary, syncScans } from './api';
import { getMeta, markSynced, replaceDictionary, unsyncedScans } from './db';
import { invalidateLexicon } from './dictionary';

let syncing = false;

/** Выгружает несинхронизированные сканы. Без сервера история остаётся только на телефоне. */
export async function syncHistory(): Promise<void> {
  if (!SERVER_ENABLED || syncing) return;
  syncing = true;
  try {
    const pending = await unsyncedScans();
    if (!pending.length) return;
    await syncScans(pending);
    await markSynced(pending.map((s) => s.id));
  } catch {
    // офлайн или сервер недоступен — попробуем при следующем запуске
  } finally {
    syncing = false;
  }
}

/** Скачивает словарь, если версия на сервере новее (ETag). Возвращает true при обновлении. */
export async function refreshDictionary(): Promise<boolean> {
  if (!SERVER_ENABLED) return false;
  const etag = await getMeta('dictionary_etag');
  const result = await fetchDictionary(etag);
  if (!result) return false;
  await replaceDictionary(result.data, result.etag);
  invalidateLexicon();
  return true;
}
