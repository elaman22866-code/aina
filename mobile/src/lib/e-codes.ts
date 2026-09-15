// Порт find_e_codes из backend/app/domain/normalize.py для офлайн-режима.
// Держите правила синхронными: тесты-примеры — в backend/tests/test_normalize.py.

const ROMAN = 'i{1,3}|iv|vi{0,3}|ix|x';
const LETTER = 'A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі';

const E_CODE_RE = new RegExp(
  `(?<![${LETTER}])[EЕ]\\s?[-‐–]?\\s?([1-9][0-9OОЗ]{2,3})([a-hасе])?(?:\\s?\\((${ROMAN})\\)|(${ROMAN}))?(?![${LETTER}0-9])`,
  'giu',
);

const DIGIT_LOOKALIKES: Record<string, string> = { O: '0', o: '0', О: '0', о: '0', З: '3', з: '3' };
const SUFFIX_LOOKALIKES: Record<string, string> = { а: 'a', с: 'c', е: 'e' };

export function canonicalECode(num: string, suffix?: string, roman?: string): string | null {
  const digits = num.replace(/[OoОоЗз]/g, (ch) => DIGIT_LOOKALIKES[ch]);
  if (!/^\d+$/.test(digits)) return null;
  const value = Number(digits);
  if (value < 100 || value > 1999) return null;
  let code = `E${value}`;
  if (suffix) {
    const lower = suffix.toLowerCase();
    code += SUFFIX_LOOKALIKES[lower] ?? lower;
  }
  if (roman) code += `(${roman.toLowerCase()})`;
  return code;
}

export function findECodes(text: string): string[] {
  const seen = new Set<string>();
  for (const match of text.matchAll(E_CODE_RE)) {
    const code = canonicalECode(match[1], match[2], match[3] ?? match[4]);
    if (code) seen.add(code);
  }
  return [...seen];
}
