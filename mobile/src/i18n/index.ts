import { getLocales } from 'expo-localization';

import { type Lang, LANGS } from '@/constants';
import { useProfile } from '@/hooks/use-profile';

import { en } from './en';
import { kk } from './kk';
import { pluralIndex } from './plural';
import { ru, type Messages } from './ru';

const MESSAGES: Record<Lang, Messages> = { ru, kk, en };

export function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode ?? 'ru';
  return (LANGS as readonly string[]).includes(code) ? (code as Lang) : 'ru';
}

type Params = Record<string, string | number>;

export function translate(lang: Lang, key: keyof Messages, params?: Params): string {
  let text: string = MESSAGES[lang][key] ?? ru[key];
  for (const [name, value] of Object.entries(params ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

/**
 * Текст с числом в нужной форме. Формы в сообщении — через «|»: по-русски три
 * («{count} запись|{count} записи|{count} записей»), по-английски две, по-казахски одна —
 * после числительного слово не меняется. `params.count` можно передать уже отформатированным.
 */
export function translateCount(lang: Lang, key: keyof Messages, count: number, params?: Params): string {
  const forms = translate(lang, key, { count, ...params }).split('|');
  return forms[Math.min(pluralIndex(lang, count), forms.length - 1)];
}

export function useT() {
  const { profile } = useProfile();
  return (key: keyof Messages, params?: Params) => translate(profile.lang, key, params);
}

export type { Messages };
