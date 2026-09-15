// Порт backend/app/domain/classifier.py. Продуктовые правила оценки описаны там.

import type { Risk } from '@/constants';

import type { Match } from './matcher';
import type { ParsedIngredient } from './parser';
import { pyRound } from './text';

const RED_FIRST_PENALTY = 35;
const RED_NEXT_PENALTY = 15;
const YELLOW_PENALTY = 10;
const YELLOW_MINOR_PENALTY = 5; // жёлтый ингредиент не в первых позициях
const YELLOW_PENALTY_CAP = 45;
const MAJOR_POSITIONS = 3;
const MIN_COVERAGE = 0.5;

const BANDS: Record<'red' | 'yellow' | 'green', [number, number]> = {
  red: [0, 39],
  yellow: [40, 69],
  green: [70, 100],
};

export type ScoredComponent = { item: ParsedIngredient; match: Match; topPosition: number };

export type RawHighlight = { kind: 'additive' | 'ingredient'; id: number; key: string; risk: Risk };

export type RawClassification = {
  score: number | null;
  overall: Risk;
  counts: Record<Risk, number>;
  coverage: number;
  highlights: RawHighlight[];
};

const riskOf = (c: ScoredComponent): Risk => c.match.entry?.risk ?? 'unknown';

export function classify(components: ScoredComponent[]): RawClassification {
  const counts: Record<Risk, number> = { green: 0, yellow: 0, red: 0, unknown: 0 };
  const unique = new Map<string, ScoredComponent>();
  let unknown = 0;

  for (const comp of components) {
    if (comp.item.children.length) continue; // составной ингредиент оценивается через вложенные
    const entry = comp.match.entry;
    if (!entry) {
      unknown += 1;
      continue;
    }
    const key = `${entry.kind}:${entry.id}`;
    // При дублях оставляем самое раннее вхождение — оно определяет вес ингредиента.
    const existing = unique.get(key);
    if (!existing || comp.topPosition < existing.topPosition) unique.set(key, comp);
  }

  const kept = [...unique.values()];
  for (const comp of kept) counts[riskOf(comp)] += 1;
  counts.unknown = unknown;

  const total = kept.length + unknown;
  if (total === 0) return { score: null, overall: 'unknown', counts, coverage: 0, highlights: [] };
  const coverage = pyRound(kept.length / total, 3);

  const reds = kept.filter((c) => riskOf(c) === 'red');
  const yellows = kept.filter((c) => riskOf(c) === 'yellow');

  let penalty = 0;
  if (reds.length) penalty += RED_FIRST_PENALTY + RED_NEXT_PENALTY * (reds.length - 1);
  const yellowPenalty = yellows.reduce((sum, c) => sum + yellowWeight(c), 0);
  penalty += Math.min(yellowPenalty, YELLOW_PENALTY_CAP);
  const rawScore = Math.max(0, 100 - penalty);

  let overall: Risk;
  if (reds.length) overall = 'red';
  else if (coverage < MIN_COVERAGE) overall = 'unknown';
  else if (yellows.length) overall = 'yellow';
  else overall = 'green';

  let score: number | null = null;
  if (overall !== 'unknown') {
    // Сырой скор масштабируется в диапазон цвета, а не обрезается.
    const [low, high] = BANDS[overall];
    score = pyRound(low + ((high - low) * rawScore) / 100);
  }

  // Стабильная сортировка, как sorted() в Python: красные первыми, затем по позиции.
  const ordered = [...reds, ...yellows].sort(
    (a, b) => Number(riskOf(a) !== 'red') - Number(riskOf(b) !== 'red') || a.topPosition - b.topPosition,
  );
  const highlights = ordered.map((c) => ({
    kind: c.match.entry!.kind,
    id: c.match.entry!.id,
    key: c.match.entry!.key,
    risk: riskOf(c),
  }));
  return { score, overall, counts, coverage, highlights };
}

function yellowWeight(comp: ScoredComponent): number {
  return comp.match.entry!.kind === 'additive' || comp.topPosition < MAJOR_POSITIONS
    ? YELLOW_PENALTY
    : YELLOW_MINOR_PENALTY;
}
