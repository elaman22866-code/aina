// Ассистент в приложении: настоящий каталог (expo-sqlite), словарь и Edge Function в Supabase.
// Логика — в client.ts, tools.ts и local.ts; здесь только то, что нельзя запустить в тестах.

import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';

import type { Lang } from '@/constants';

import { catalogProduct, catalogSearchProducts } from '../catalog';
import { BUNDLED_DICTIONARY, getLexicon } from '../dictionary';
import type { FitProfile } from '../fit';
import { getSupabase } from '../supabase';
import type { Transport, TransportError } from './client';
import { type AssistantResponse, PROTOCOL_VERSION } from './protocol';
import { type AssistantTools, createAssistantTools } from './tools';

/** Модель с инструментами отвечает за несколько секунд; минута — уже явная беда со связью. */
const REQUEST_TIMEOUT_MS = 60_000;

export async function deviceTools(lang: Lang, profile: FitProfile): Promise<AssistantTools> {
  return createAssistantTools({
    lang,
    profile,
    catalog: { search: catalogSearchProducts, product: catalogProduct },
    lexicon: await getLexicon(),
    dictionary: BUNDLED_DICTIONARY,
  });
}

/** Запросы к функции `assistant` от имени вошедшего пользователя. null — Supabase не настроен. */
export function supabaseTransport(): Transport | null {
  const supabase = getSupabase();
  if (!supabase) return null;

  return async (request) => {
    try {
      const { data, error } = await supabase.functions.invoke<AssistantResponse>('assistant', {
        body: request,
        timeout: REQUEST_TIMEOUT_MS,
      });
      if (error) return { ok: false, error: await errorCode(error) };
      if (!data || data.v !== PROTOCOL_VERSION || !data.message) return { ok: false, error: 'error' };
      return { ok: true, data: { ...data, message: { ...data.message, calls: data.message.calls ?? [] } } };
    } catch {
      return { ok: false, error: 'network' };
    }
  };
}

const KNOWN: readonly TransportError[] = ['not_configured', 'limit', 'refusal', 'busy'];

async function errorCode(error: unknown): Promise<TransportError> {
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    // Функцию ещё не развернули — для приложения это то же, что «не настроено».
    if (response.status === 404) return 'not_configured';
    if (response.status === 401 || response.status === 403) return 'unauthorized';
    const body = await response.json().catch(() => null);
    const code = typeof body?.error === 'string' ? (body.error as TransportError) : null;
    return code && KNOWN.includes(code) ? code : 'error';
  }
  if (error instanceof FunctionsFetchError) return 'network';
  return 'error';
}
