import { fetchDictionary, syncScans } from './api';
import { getMeta, markSynced, replaceDictionary, unsyncedScans } from './db';

let syncing = false;

/** Выгружает несинхронизированные сканы. Ошибки сети молча откладывают синхронизацию. */
export async function syncHistory(): Promise<void> {
  if (syncing) return;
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
  const etag = await getMeta('dictionary_etag');
  const result = await fetchDictionary(etag);
  if (!result) return false;
  await replaceDictionary(result.data, result.etag);
  return true;
}
