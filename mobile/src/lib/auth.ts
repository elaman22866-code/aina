// Регистрация и вход через Supabase. Подтверждение почты и сброс пароля — шестизначным кодом
// из письма: ссылки открываются во внешнем браузере и в Expo Go возвращают не туда.
//
// Ошибки Supabase приходят на английском, поэтому здесь они превращаются в код,
// которому экран находит перевод в src/i18n.

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';

import { ACCOUNTS_ENABLED, OTP_LENGTH, SUPABASE_URL } from '@/constants';

import * as SecureStore from './secure-storage';
import { authStorageKey, getSupabase } from './supabase';

const GUEST_KEY = 'sostav.guest_mode';

export type AuthErrorCode =
  | 'invalidEmail'
  | 'weakPassword'
  | 'wrongCredentials'
  | 'wrongCode'
  | 'codeExpired'
  | 'emailTaken'
  | 'emailNotAllowed'
  | 'emailNotConfirmed'
  | 'tooManyRequests'
  | 'network'
  | 'unknown';

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode, message?: string) {
    super(message ?? code);
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const isEmail = (value: string) => EMAIL_RE.test(value.trim());
export const isPasswordStrong = (value: string) => value.length >= 8;
export const isCode = (value: string) => new RegExp(`^\\d{${OTP_LENGTH}}$`).test(value.trim());

/**
 * Сообщение Supabase → код ошибки, по которому экран берёт текст на языке пользователя.
 *
 * Порядок проверок важен: общие слова «email» и «password» встречаются почти в каждом
 * сообщении, поэтому сначала распознаём частные случаи. Скажем, «Email rate limit exceeded» —
 * это «слишком часто», а «Email address … not authorized» — встроенная почта Supabase, которая
 * пишет только участникам проекта; ни то ни другое не «неверная почта».
 */
export function authErrorCode(message: string, status?: number, code?: string): AuthErrorCode {
  const text = message.toLowerCase();
  if (status === 429 || text.includes('rate limit') || text.includes('too many') || text.includes('for security purposes'))
    return 'tooManyRequests';
  if (code === 'email_address_not_authorized' || text.includes('not authorized')) return 'emailNotAllowed';
  if (text.includes('network') || text.includes('failed to fetch')) return 'network';
  if (text.includes('already registered') || text.includes('already been registered')) return 'emailTaken';
  if (text.includes('invalid login credentials')) return 'wrongCredentials';
  if (text.includes('not confirmed')) return 'emailNotConfirmed';
  if (text.includes('expired')) return 'codeExpired';
  if (text.includes('otp') || text.includes('token')) return 'wrongCode';
  if (text.includes('password')) return 'weakPassword';
  if (text.includes('email')) return 'invalidEmail';
  return 'unknown';
}

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new AuthError('unknown', 'Supabase не настроен');
  return supabase;
}

function fail(error: { message: string; status?: number; code?: string }): never {
  throw new AuthError(authErrorCode(error.message, error.status, error.code), error.message);
}

/**
 * Регистрация. Обычно письмо с кодом уходит сразу, а сессия появится после verifyCode —
 * тогда возвращается null. Если в Supabase выключено подтверждение почты, сессия приходит
 * сразу: экран кода тогда не нужен, код просто не придёт.
 *
 * Уже подтверждённую почту Supabase ошибкой не называет (чтобы не выдавать, кто
 * зарегистрирован): отвечает пустышкой без identities и письма не шлёт. Без этой проверки
 * экран кода ждал бы письмо, которого не будет.
 */
export async function signUp(email: string, password: string): Promise<Session | null> {
  if (!isEmail(email)) throw new AuthError('invalidEmail');
  if (!isPasswordStrong(password)) throw new AuthError('weakPassword');
  const { data, error } = await client().auth.signUp({ email: email.trim(), password });
  if (error) fail(error);
  if (data.user?.identities?.length === 0) throw new AuthError('emailTaken');
  return data.session;
}

/** Подтверждение почты кодом из письма. Возвращает сессию — пользователь сразу входит. */
export async function verifyCode(email: string, code: string, type: 'signup' | 'recovery' = 'signup') {
  if (!isCode(code)) throw new AuthError('wrongCode');
  const { data, error } = await client().auth.verifyOtp({ email: email.trim(), token: code.trim(), type });
  if (error) fail(error);
  return data.session;
}

/** Прислать код заново: письмо приходит новое, старый код перестаёт действовать. */
export async function resendCode(email: string, type: 'signup' | 'recovery'): Promise<void> {
  if (type === 'recovery') return requestPasswordReset(email);
  const { error } = await client().auth.resend({ type: 'signup', email: email.trim() });
  if (error) fail(error);
}

export async function signIn(email: string, password: string): Promise<Session | null> {
  if (!isEmail(email)) throw new AuthError('invalidEmail');
  const { data, error } = await client().auth.signInWithPassword({ email: email.trim(), password });
  if (error) fail(error);
  return data.session;
}

/** Письмо со кодом для сброса пароля. Дальше verifyCode(..., 'recovery') и setPassword. */
export async function requestPasswordReset(email: string): Promise<void> {
  if (!isEmail(email)) throw new AuthError('invalidEmail');
  const { error } = await client().auth.resetPasswordForEmail(email.trim());
  if (error) fail(error);
}

export async function setPassword(password: string): Promise<void> {
  if (!isPasswordStrong(password)) throw new AuthError('weakPassword');
  const { error } = await client().auth.updateUser({ password });
  if (error) fail(error);
}

export async function signOut(): Promise<void> {
  const supabase = getSupabase();
  if (supabase) await supabase.auth.signOut();
}

/**
 * Сессия, сохранённая на телефоне, — сразу и без сети, пусть даже с истёкшим токеном. Для запуска:
 * `currentSession` с истёкшим токеном ждёт ответа сервера (при плохой связи — до 30 секунд).
 */
export async function storedSession(): Promise<Session | null> {
  if (!ACCOUNTS_ENABLED) return null;
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(authStorageKey(SUPABASE_URL!))) ?? 'null') as Session | null;
    return saved?.access_token && saved.refresh_token && saved.user?.id ? saved : null;
  } catch {
    return null;
  }
}

/** Действующая сессия. Истёкший токен обновляется на сервере, поэтому ответ может прийти не сразу. */
export async function currentSession(): Promise<Session | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

/**
 * Подписка на вход и выход. Возвращает функцию отписки. Пустая INITIAL_SESSION — не выход: она приходит
 * и тогда, когда токен не удалось обновить без сети. О настоящем выходе сообщает SIGNED_OUT.
 */
export function onAuthChange(handler: (session: Session | null) => void): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION' && !session) return;
    handler(session);
  });
  return () => data.subscription.unsubscribe();
}

// ---------- режим «без аккаунта» ----------

/** Пользователь выбрал «Продолжить без аккаунта»: экран входа больше не показываем. */
export async function isGuest(): Promise<boolean> {
  return (await SecureStore.getItemAsync(GUEST_KEY)) === '1';
}

export async function setGuest(value: boolean): Promise<void> {
  if (value) await SecureStore.setItemAsync(GUEST_KEY, '1');
  else await SecureStore.deleteItemAsync(GUEST_KEY);
}
