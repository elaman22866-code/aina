import type { Lang } from '@/constants';

const LOCALES: Record<Lang, string> = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-GB' };

/**
 * Дата и время скана. По-казахски месяц цифрами: сокращённых названий месяцев на казахском
 * нет во многих движках, и вместо «қыр.» выходит «M09» (так было в Chrome).
 */
export function formatDateTime(date: Date, lang: Lang): string {
  const options: Intl.DateTimeFormatOptions =
    lang === 'kk'
      ? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' };
  try {
    return new Intl.DateTimeFormat(LOCALES[lang], options).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

/**
 * Число по правилам языка: «42,4» по-русски и по-казахски, «42.4» по-английски.
 * Одна цифра после запятой — точнее на упаковке всё равно не пишут.
 */
export function formatNumber(value: number, lang: Lang): string {
  try {
    return new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: 1 }).format(value);
  } catch {
    // Движок без нужной локали: лучше точка, чем исключение на карточке товара.
    return String(Number(value.toFixed(1)));
  }
}
