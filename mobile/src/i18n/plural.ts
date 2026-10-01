import type { Lang } from '@/constants';

/**
 * Номер формы слова после числа. Русский: 1 запись (0), 2 записи (1), 5 записей (2);
 * английский: 1 record (0), 2 records (1); казахский: форма одна — после числительного
 * существительное не меняется («5 жазба»).
 */
export function pluralIndex(lang: Lang, n: number): number {
  if (lang === 'en') return n === 1 ? 0 : 1;
  if (lang !== 'ru') return 0;
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return 0;
  if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return 1;
  return 2;
}
