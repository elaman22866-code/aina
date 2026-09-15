import type { Lang } from '@/constants';

import { additiveByCode } from './db';
import { findECodes } from './e-codes';
import type { Analysis, Ingredient } from './types';

/**
 * Урезанный анализ без сети: только Е-коды из текста, цвет — из сохранённого словаря.
 * Полный разбор (синонимы, вложенность, скор) выполняет сервер.
 */
export async function analyzeOffline(text: string, lang: Lang): Promise<Analysis> {
  const ingredients: Ingredient[] = [];
  for (const code of findECodes(text)) {
    const entry = await additiveByCode(code);
    ingredients.push({
      text: code,
      name: code,
      function_label: null,
      percent: null,
      risk: entry?.risk ?? 'unknown',
      match: entry
        ? {
            kind: 'additive',
            key: entry.key,
            name: entry.name[lang] ?? entry.name.ru ?? entry.name.en ?? entry.key,
            explanation: entry.rationale[lang] ?? entry.rationale.ru ?? null,
            method: 'e_code',
            confidence: 1,
            allergens: entry.allergens,
          }
        : null,
      children: [],
    });
  }

  const risks = ingredients.map((i) => i.risk);
  const overall = risks.includes('red') ? 'red' : risks.includes('yellow') ? 'yellow' : 'unknown';
  return {
    classification: {
      score: null,
      overall,
      counts: {},
      coverage: 0,
      highlights: [],
    },
    ingredients,
    allergens: { contains: [...new Set(ingredients.flatMap((i) => i.match?.allergens ?? []))], may_contain: [] },
    dictionary_version: 'offline',
  };
}
