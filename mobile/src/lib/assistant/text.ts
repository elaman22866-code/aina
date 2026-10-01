// Строки интерфейса для кода ассистента, который работает вне React: шаблонные ответы
// локального режима и подписи в результатах инструментов. Таблицы те же, что у useT —
// src/i18n; здесь только подстановка параметров без хуков.

import type { Lang } from '@/constants';
import { en } from '@/i18n/en';
import { kk } from '@/i18n/kk';
import { pluralIndex } from '@/i18n/plural';
import { type Messages, ru } from '@/i18n/ru';

const TABLES: Record<Lang, Messages> = { ru, kk, en };

export type MessageKey = keyof Messages;

export function tr(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  let text: string = TABLES[lang][key] ?? ru[key];
  for (const [name, value] of Object.entries(params ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

/** Число со словом в нужной форме: формы в сообщении через «|», как у translateCount в src/i18n. */
export function trCount(lang: Lang, key: MessageKey, count: number, shown: string = String(count)): string {
  const forms = tr(lang, key, { count: shown }).split('|');
  return forms[Math.min(pluralIndex(lang, count), forms.length - 1)];
}
