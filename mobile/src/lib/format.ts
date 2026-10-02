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

/** День для заголовка в истории: «28 сентября»; по-казахски — цифрами, как в formatDateTime. */
export function formatDay(date: Date, lang: Lang): string {
  const options: Intl.DateTimeFormatOptions =
    lang === 'kk' ? { day: '2-digit', month: '2-digit', year: 'numeric' } : { day: 'numeric', month: 'long' };
  try {
    return new Intl.DateTimeFormat(LOCALES[lang], options).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** Только время — в строке истории под заголовком дня: «09:41». */
export function formatTime(date: Date, lang: Lang): string {
  try {
    return new Intl.DateTimeFormat(LOCALES[lang], { hour: '2-digit', minute: '2-digit' }).format(date);
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

// Создать Intl.NumberFormat заметно дороже, чем отформатировать число, а в таблицах реестра
// чисел тысячи — поэтому форматтеры переиспользуем.
const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(lang: Lang, minDigits: number, maxDigits: number): Intl.NumberFormat {
  const key = `${lang}:${minDigits}:${maxDigits}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(LOCALES[lang], { minimumFractionDigits: minDigits, maximumFractionDigits: maxDigits });
    numberFormats.set(key, format);
  }
  return format;
}

/**
 * Число всегда с заданным числом знаков после запятой: «164,0», а не «164» — так столбцы
 * средних значений в дашборде реестра читаются ровно.
 */
export function formatFixed(value: number, lang: Lang, digits = 1): string {
  try {
    return numberFormat(lang, digits, digits).format(value);
  } catch {
    return value.toFixed(digits);
  }
}

/**
 * Число по правилам языка: «42,4» по-русски и по-казахски, «42.4» по-английски.
 * Одна цифра после запятой — точнее на упаковке всё равно не пишут.
 */
export function formatNumber(value: number, lang: Lang): string {
  try {
    return numberFormat(lang, 0, 1).format(value);
  } catch {
    // Движок без нужной локали: лучше точка, чем исключение на карточке товара.
    return String(Number(value.toFixed(1)));
  }
}
