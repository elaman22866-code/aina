// Заявки «товар от пользователя»: сфотографированный состав товара, которого нет в каталоге, уходит
// на проверку в Supabase (таблица product_submissions), если человек вошёл в аккаунт. Без сети заявка
// ждёт в очереди на телефоне и уходит при следующем запуске. Таблицы нет (миграция не применена) —
// заявка тоже просто ждёт.

import * as Crypto from 'expo-crypto';

import type { Lang } from '@/constants';

import { getMeta, setMeta } from './db';
import { getSupabase } from './supabase';

const OUTBOX_KEY = 'submissions.outbox';
/** Больше в очереди не держим: заявки старше просто не дождались сети. */
const MAX_QUEUED = 50;

export type Submission = {
  id: string;
  barcode: string | null;
  name: string | null;
  ingredients_text: string;
  lang: Lang;
  created_at: string;
};

async function readOutbox(): Promise<Submission[]> {
  try {
    const list = JSON.parse((await getMeta(OUTBOX_KEY)) ?? '[]');
    return Array.isArray(list) ? (list as Submission[]) : [];
  } catch {
    return [];
  }
}

/** В очередь: состав короче 10 знаков не отправляем — его не примет и таблица. */
export async function queueSubmission(input: { barcode: string | null; name: string | null; text: string; lang: Lang }) {
  const text = input.text.trim();
  if (text.length < 10) return;
  const item: Submission = {
    id: Crypto.randomUUID(),
    barcode: input.barcode,
    name: input.name,
    ingredients_text: text.slice(0, 5000),
    lang: input.lang,
    created_at: new Date().toISOString(),
  };
  const outbox = [...(await readOutbox()), item].slice(-MAX_QUEUED);
  await setMeta(OUTBOX_KEY, JSON.stringify(outbox));
}

let flushing = false;

/** Отправляет очередь от имени вошедшего. Возвращает, сколько ушло; ошибки — только «потом». */
export async function flushSubmissions(userId: string | null): Promise<number> {
  const supabase = getSupabase();
  if (!supabase || !userId || flushing) return 0;
  flushing = true;
  try {
    const outbox = await readOutbox();
    if (!outbox.length) return 0;
    const { error } = await supabase
      .from('product_submissions')
      .upsert(outbox.map((item) => ({ ...item, user_id: userId })), { onConflict: 'id', ignoreDuplicates: true });
    if (error) {
      if (__DEV__) console.warn('[submissions] не отправлены:', error.message);
      return 0;
    }
    const sent = new Set(outbox.map((item) => item.id));
    await setMeta(OUTBOX_KEY, JSON.stringify((await readOutbox()).filter((item) => !sent.has(item.id))));
    return outbox.length;
  } catch {
    return 0;
  } finally {
    flushing = false;
  }
}
