// Обращения AINA Care на телефоне: список в зашифрованной локальной базе (meta, SQLCipher; в Expo Go —
// без шифрования, о чём сказано в профиле), фото — в личной папке приложения (photos.ts).
// Черновик сохраняется при каждой правке и переживает перезапуск; удаление стирает и фото.

import { randomUUID } from 'expo-crypto';

import { getMeta, setMeta } from '@/lib/db';

import { type Incident, newIncident, parseIncidents, type TextField, upsertIncident } from './incident';
import { deleteIncidentFiles } from './photos';

const KEY = 'care.incidents';

export async function loadIncidents(): Promise<Incident[]> {
  return parseIncidents(await getMeta(KEY));
}

export async function loadIncident(id: string): Promise<Incident | null> {
  return (await loadIncidents()).find((item) => item.id === id) ?? null;
}

export async function saveIncident(incident: Incident): Promise<void> {
  const list = await loadIncidents();
  await setMeta(KEY, JSON.stringify(upsertIncident(list, { ...incident, updatedAt: new Date().toISOString() })));
}

/** Новое обращение (черновик) с подсказками из карточки товара; возвращает его id для перехода. */
export async function startIncident(prefill: Partial<Pick<Incident, TextField>> = {}): Promise<string> {
  const incident = newIncident(randomUUID(), new Date(), prefill);
  await saveIncident(incident);
  return incident.id;
}

export async function deleteIncident(id: string): Promise<void> {
  const list = await loadIncidents();
  await setMeta(KEY, JSON.stringify(list.filter((item) => item.id !== id)));
  await deleteIncidentFiles(id).catch(() => {});
}

/** «Удалить мои данные» в профиле: все обращения и все их фото. */
export async function deleteAllIncidents(): Promise<void> {
  const list = await loadIncidents();
  await setMeta(KEY, '[]');
  await Promise.allSettled(list.map((item) => deleteIncidentFiles(item.id)));
}
