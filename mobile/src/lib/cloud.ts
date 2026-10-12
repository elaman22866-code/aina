// Синхронизация с Supabase: профиль, история сканов и избранное.
// Приложение работает и без сети, и без аккаунта: любая ошибка здесь лишь откладывает обмен.

import type { Lang } from '@/constants';

import { listScans, markSynced, unsyncedScans } from './db';
import { fromRemote, type Profile, type RemoteProfile, toRemote } from './profile';
import { getSupabase } from './supabase';

export type Favorite = { barcode: string; name: string | null; addedAt: string };

/** Профиль из облака. null — записи ещё нет (или запрос не удался). */
export async function pullProfile(userId: string, fallbackLang: Lang): Promise<Profile | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error || !data) return null;
  return fromRemote(data as RemoteProfile, fallbackLang);
}

export async function pushProfile(profile: Profile, userId: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.from('profiles').upsert(toRemote(profile, userId));
}

/** Выгружает сканы, которых ещё нет в облаке, и помечает их синхронизированными. */
export async function pushScans(userId: string): Promise<number> {
  const supabase = getSupabase();
  if (!supabase) return 0;
  const pending = await unsyncedScans();
  if (!pending.length) return 0;

  const { error } = await supabase.from('scans').upsert(
    pending.map((scan) => ({
      id: scan.id,
      user_id: userId,
      barcode: scan.barcode,
      name: scan.name,
      score: scan.score,
      risk: scan.risk,
      mode: scan.mode,
      scanned_at: scan.scanned_at,
    })),
  );
  if (error) return 0;
  await markSynced(pending.map((scan) => scan.id));
  return pending.length;
}

/** Сканы из облака, которых нет на телефоне: нужны после входа на новом устройстве. */
export async function pullScans(limit = 200) {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('scans')
    .select('*')
    .order('scanned_at', { ascending: false })
    .limit(limit);
  if (error || !data) return [];
  const known = new Set((await listScans(limit)).map((scan) => scan.id));
  return data.filter((row) => !known.has(row.id as string));
}

export async function listFavorites(): Promise<Favorite[]> {
  const supabase = getSupabase();
  if (!supabase) return [];
  const { data, error } = await supabase.from('favorites').select('*').order('added_at', { ascending: false });
  if (error || !data) return [];
  return data.map((row) => ({
    barcode: row.barcode as string,
    name: (row.name as string | null) ?? null,
    addedAt: row.added_at as string,
  }));
}

export async function addFavorite(userId: string, barcode: string, name: string | null): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.from('favorites').upsert({ user_id: userId, barcode, name, added_at: new Date().toISOString() });
}

export async function removeFavorite(userId: string, barcode: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.from('favorites').delete().eq('user_id', userId).eq('barcode', barcode);
}

/**
 * Удаление облачных данных пользователя: профиль, история, избранное.
 * Сам аккаунт остаётся — его удаляет только сам Supabase (auth.admin недоступен из приложения).
 */
export async function wipeCloudData(userId: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await Promise.allSettled([
    supabase.from('scans').delete().eq('user_id', userId),
    supabase.from('favorites').delete().eq('user_id', userId),
    supabase.from('profiles').delete().eq('id', userId),
    supabase.from('product_submissions').delete().eq('user_id', userId),
  ]);
}
