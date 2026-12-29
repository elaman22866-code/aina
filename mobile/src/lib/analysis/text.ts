// Порт backend/app/domain/normalize.py. Правила меняются в обоих местах одновременно:
// jest-тест parity.test.ts сверяет результат с эталонами, которые считает Python.
//
// Регулярные выражения собраны из явных классов символов, а не из \w, \b и \p{L}:
// в JavaScript \w и \b понимают только латиницу, а поддержка \p{...} в Hermes неполная.

/** Буквы латиницы и кириллицы, включая казахские Ә Ғ Қ Ң Ө Ұ Ү Һ І. */
export const LETTERS = 'A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі';
/** Аналог Unicode-\w в Python для текстов на ru/kk/en. */
export const WORD_CHARS = '0-9A-Za-z_\\u00C0-\\u024F\\u0400-\\u04FF';

const ROMAN = 'i{1,3}|iv|vi{0,3}|ix|x';
const E_CODE_SOURCE = `(?<![${LETTERS}])[EЕ]\\s?[-‐–]?\\s?([1-9][0-9OОЗ]{2,3})([a-hасе])?(?:\\s?\\((${ROMAN})\\)|(${ROMAN}))?(?![${LETTERS}0-9])`;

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

/** Все Е-коды из фрагмента в порядке появления, без дублей. */
export function findECodes(text: string): string[] {
  const seen = new Set<string>();
  for (const match of text.matchAll(new RegExp(E_CODE_SOURCE, 'gi'))) {
    const code = canonicalECode(match[1], match[2], match[3] ?? match[4]);
    if (code) seen.add(code);
  }
  return [...seen];
}

export function stripECodes(text: string): string {
  return text.replace(new RegExp(E_CODE_SOURCE, 'gi'), ' ');
}

// Латинские буквы, которые в русском или казахском слове стоят вместо похожей кириллической:
// «Cахар», «peгулятор», «өсiмдiк». r → г, n → п, u → и — частая путаница распознавания текста с фото.
const LATIN_LOOKALIKES = 'ABCEHIKMOPTXYabcehikmnoprtuxy';
const CYRILLIC_FOR_LATIN = 'АВСЕНІКМОРТХУаьсеһікмпоргтиху';
/** Кириллические буквы, у которых есть латинский двойник: по ним язык слова не определить. */
const CYRILLIC_TWINS = 'АВЕКМНОРСТУХІҺавекмнорстухіһ';
// Слово вплотную к цифре — это Е-код или единица измерения: «E160аi» трогать нельзя.
const WORD_RE = new RegExp(`(?<![${LETTERS}0-9])[${LETTERS}]{2,}(?![${LETTERS}0-9])`, 'g');

/**
 * Заменяет латинские буквы кириллическими внутри смешанных слов. Слово считается русским или казахским,
 * если в нём есть буква без латинского двойника или кириллицы не меньше, чем латиницы.
 */
export function fixLookalikes(text: string): string {
  return text.replace(WORD_RE, (word) => {
    let fixed = '';
    let latin = 0;
    let certain = false;
    for (const ch of word) {
      if (/[A-Za-z]/.test(ch)) {
        const index = LATIN_LOOKALIKES.indexOf(ch);
        if (index < 0) return word;
        latin++;
        fixed += CYRILLIC_FOR_LATIN[index];
      } else {
        if (!CYRILLIC_TWINS.includes(ch)) certain = true;
        fixed += ch;
      }
    }
    return latin > 0 && (certain || word.length - latin >= latin) ? fixed : word;
  });
}

const PUNCT_EDGES_RE = /^[\s.,;:*•·\-–—]+|[\s.,;:*•·\-–—]+$/g;

function nfkc(text: string): string {
  try {
    return text.normalize('NFKC');
  } catch {
    return text; // движок без Intl: NFKC нужен только для редких символов вроде неразрывных дробей
  }
}

/** Ключ для сопоставления: NFKC, латинские двойники в русских словах, нижний регистр, ё→е, одиночные пробелы, без краевой пунктуации. */
export function normalizeText(text: string): string {
  return fixLookalikes(nfkc(text)).toLowerCase().replaceAll('ё', 'е').replace(/\s+/g, ' ').replace(PUNCT_EDGES_RE, '');
}

/** Слова строки, как str.split() в Python: без пустых элементов. */
export function words(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/** Ключ без учёта порядка слов: «масло пальмовое» == «пальмовое масло». */
export function wordBagKey(text: string): string {
  return words(normalizeText(text)).sort().join(' ');
}

/** str.strip(chars) из Python. */
export function stripChars(text: string, chars: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && chars.includes(text[start])) start++;
  while (end > start && chars.includes(text[end - 1])) end--;
  return text.slice(start, end);
}

/** round() из Python: половины округляются к чётному («банковское» округление). */
export function pyRound(value: number, digits = 0): number {
  const factor = 10 ** digits;
  const scaled = value * factor;
  const floor = Math.floor(scaled);
  const diff = scaled - floor;
  let result: number;
  if (Math.abs(diff - 0.5) < 1e-9) result = floor % 2 === 0 ? floor : floor + 1;
  else result = Math.round(scaled);
  return result / factor;
}
