// Клиент Supabase: аккаунт, синхронизация истории и профиля, прокси ассистента.
// Ключей нет — клиент не создаётся, и приложение работает полностью на телефоне.
//
// В приложении лежит только публичный anon-ключ, доступ к данным ограничивает RLS
// (каждый видит лишь свои строки). Ключей нейросети здесь нет: они живут в секретах Supabase.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
// URL/URLSearchParams в React Native неполные, supabase-js без этого полифила не соберёт запросы.
import 'react-native-url-polyfill/auto';

import { ACCOUNTS_ENABLED, SUPABASE_ANON_KEY, SUPABASE_URL } from '@/constants';

let client: SupabaseClient | null = null;

/**
 * Под этим ключом supabase-js хранит сессию. Значение то же, что библиотека берёт сама: другой ключ
 * разлогинил бы всех. Задан явно, чтобы `storedSession` (auth.ts) читал сессию без запроса в сеть.
 */
export const authStorageKey = (url: string) => `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

/** Клиент Supabase или null, если ключи не заданы. Вызывающий код обязан проверять null. */
export function getSupabase(): SupabaseClient | null {
  if (!ACCOUNTS_ENABLED) return null;
  client ??= createClient(SUPABASE_URL!, SUPABASE_ANON_KEY!, {
    auth: {
      storage: AsyncStorage,
      storageKey: authStorageKey(SUPABASE_URL!),
      autoRefreshToken: true,
      persistSession: true,
      // Вход по коду из письма, а не по ссылке: разбирать адрес возврата незачем.
      detectSessionInUrl: false,
    },
  });
  return client;
}

/**
 * Обновление токена только когда приложение на экране: в фоне iOS усыпляет таймеры,
 * и Supabase советует останавливать автообновление, иначе оно срабатывает пачкой при возврате.
 */
export function startAuthAutoRefresh(): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};

  // AppState.currentState в React Native 0.88 бывает null до первого события — считаем это «не активно».
  const apply = (state: string | null | undefined) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  };
  apply(AppState.currentState);
  const subscription = AppState.addEventListener('change', apply);
  return () => subscription.remove();
}
