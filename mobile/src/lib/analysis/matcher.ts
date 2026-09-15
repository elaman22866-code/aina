// Порт backend/app/domain/matcher.py: сопоставление разобранных ингредиентов со словарём.

import type { DictEntry, Lexicon } from './lexicon';
import type { ParsedIngredient } from './parser';
import { pyRound, words } from './text';

const FUZZY_THRESHOLD = 0.6;
// Короткие токены («соль», «вода») нечётко не сопоставляем: слишком много ложных совпадений.
const FUZZY_MIN_LENGTH = 6;
// Однословный фрагмент короче 4 букв («и», «из») не ищем в словаре.
const MIN_WINDOW_WORD_LENGTH = 4;

export type MatchMethod = 'e_code' | 'alias' | 'fuzzy' | 'none';

export type Match = { entry: DictEntry | null; method: MatchMethod; score: number };

const NO_MATCH: Match = { entry: null, method: 'none', score: 0 };

export function matchIngredient(item: ParsedIngredient, lexicon: Lexicon): Match {
  // 1. Явный Е-код надёжнее любого названия: «краситель сахарный колер IV (E150d)».
  for (const code of item.eCodes) {
    const entry = lexicon.byECode(code);
    if (entry) return { entry, method: 'e_code', score: 1 };
  }

  // 2. Точное совпадение с синонимом, затем варианты с уточнением из скобок.
  const candidates = nameCandidates(item);
  for (const candidate of candidates) {
    const entry = lexicon.byAliasText(candidate);
    if (entry) return { entry, method: 'alias', score: 1 };
  }

  // 3. Фрагменты названия, от длинных к коротким: функциональный класс часто пишут
  //    без двоеточия — «усилитель вкуса и аромата глутамат натрия».
  for (const window of wordWindows(item.name)) {
    const entry = lexicon.byAliasText(window);
    if (entry) return { entry, method: 'alias', score: 0.9 };
  }

  // 4. Нечёткое — только для достаточно длинных токенов (ошибки OCR).
  for (const candidate of candidates) {
    if ([...candidate].length < FUZZY_MIN_LENGTH) continue;
    const found = lexicon.fuzzy(candidate, FUZZY_THRESHOLD);
    if (found) return { entry: found[0], method: 'fuzzy', score: pyRound(found[1], 3) };
  }

  return NO_MATCH;
}

/** Все непрерывные подпоследовательности слов короче полного названия, длинные первыми. */
function wordWindows(name: string): string[] {
  const parts = words(name);
  const windows: string[] = [];
  for (let size = parts.length - 1; size > 0; size--) {
    for (let start = 0; start <= parts.length - size; start++) {
      const window = parts.slice(start, start + size).join(' ');
      if (size > 1 || [...window].length >= MIN_WINDOW_WORD_LENGTH) windows.push(window);
    }
  }
  return windows;
}

function nameCandidates(item: ParsedIngredient): string[] {
  const candidates = [item.normalizedToken, item.name];
  if (item.qualifier) candidates.push(item.qualifier, `${item.qualifier} ${item.name}`);
  if (item.functionLabel && item.name) candidates.push(`${item.functionLabel} ${item.name}`);
  return [...new Set(candidates.filter(Boolean))];
}
