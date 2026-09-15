// Порт backend/app/domain/analysis.py и presenter.py: текст состава → JSON карточки.
// Выход совпадает с ответом POST /api/v1/analyze, поэтому экраны не знают, где считался анализ.

import type { Lang } from '@/constants';

import type { Analysis, Classification, Ingredient } from '../types';
import { allergensInText } from './allergens';
import { classify, type ScoredComponent } from './classifier';
import { type Lexicon, localized, localizedName } from './lexicon';
import { matchIngredient, type Match } from './matcher';
import { parseIngredients, type ParsedIngredient } from './parser';
import { normalizeText } from './text';

type Analyzed = { item: ParsedIngredient; match: Match; children: Analyzed[] };

export function analyzeText(rawText: string, lexicon: Lexicon, lang: Lang): Analysis {
  const parse = parseIngredients(rawText);
  const components: ScoredComponent[] = [];

  const visit = (item: ParsedIngredient, topPosition: number): Analyzed => {
    const match = matchIngredient(item, lexicon);
    components.push({ item, match, topPosition });
    return { item, match, children: item.children.map((child) => visit(child, topPosition)) };
  };
  const analyzed = parse.ingredients.map((item) => visit(item, item.position));

  const contains = new Set<string>();
  for (const comp of components) {
    for (const code of [...(comp.match.entry?.allergens ?? []), ...allergensInText(comp.item.normalizedToken)]) {
      contains.add(code);
    }
  }
  const mayContain = new Set<string>();
  for (const token of parse.mayContain) {
    const entry = lexicon.byAliasText(token);
    for (const code of [...(entry?.allergens ?? []), ...allergensInText(normalizeText(token))]) {
      if (!contains.has(code)) mayContain.add(code);
    }
  }

  const raw = classify(components);
  const classification: Classification = {
    ...raw,
    highlights: raw.highlights.map((h) => {
      const entry = lexicon.get(h.kind, h.id);
      return {
        ...h,
        name: entry ? localizedName(entry, lang) : h.key,
        explanation: entry ? localized(entry.rationale, lang) : null,
      };
    }),
  };

  return {
    classification,
    ingredients: analyzed.map((a) => present(a, lang)),
    allergens: { contains: [...contains], may_contain: [...mayContain] },
    dictionary_version: lexicon.version,
    parser_version: parse.parserVersion,
  };
}

function present(node: Analyzed, lang: Lang): Ingredient {
  const entry = node.match.entry;
  return {
    text: node.item.rawToken,
    name: node.item.normalizedToken,
    function_label: node.item.functionLabel,
    percent: node.item.percent,
    // Составной ингредиент без собственного совпадения оценивается по вложенным.
    risk: node.children.length && !entry ? null : (entry?.risk ?? 'unknown'),
    match: entry
      ? {
          kind: entry.kind,
          key: entry.key,
          name: localizedName(entry, lang),
          explanation: localized(entry.rationale, lang),
          method: node.match.method,
          confidence: node.match.score,
          allergens: [...entry.allergens],
        }
      : null,
    children: node.children.map((child) => present(child, lang)),
  };
}

export { Lexicon } from './lexicon';
export { PARSER_VERSION } from './parser';
