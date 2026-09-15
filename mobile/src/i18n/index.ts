import { getLocales } from 'expo-localization';

import { type Lang, LANGS } from '@/constants';
import { useProfile } from '@/hooks/use-profile';

import { en } from './en';
import { kk } from './kk';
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

export function useT() {
  const { profile } = useProfile();
  return (key: keyof Messages, params?: Params) => translate(profile.lang, key, params);
}

export type { Messages };
