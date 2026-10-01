// Сводка состава на настоящем словаре: легенда сходится с точками списка,
// вредное идёт раньше спорного и не повторяется.

import dictionary from '../../assets/dictionary.json';
import { analyzeText, Lexicon } from './analysis';
import { flaggedIngredients, flattenIngredients, ingredientTitle, riskCounts } from './ingredient-summary';
import type { DictionaryExport } from './types';

const lexicon = Lexicon.fromExport(dictionary as DictionaryExport);
const parse = (text: string) => analyzeText(text, lexicon, 'ru').ingredients;

const SAUSAGE = parse(
  'Мясо курицы, нитритная соль (соль поваренная, фиксатор окраски нитрит натрия), нитрит натрия, ' +
    'усилитель вкуса глутамат натрия, сахар, шкурка куриная',
);

describe('сводка по составу', () => {
  it('считает каждую строку списка с точкой, вложенные тоже', () => {
    const counts = riskCounts(SAUSAGE);
    const dots = flattenIngredients(SAUSAGE).filter((item) => item.risk).length;
    expect(counts.red + counts.yellow + counts.green + counts.unknown).toBe(dots);
    expect(counts.red).toBeGreaterThanOrEqual(2); // нитритная соль и нитрит натрия внутри неё
    expect(counts.unknown).toBeGreaterThanOrEqual(1); // шкурка куриная не узнана
  });

  it('вредное раньше спорного, нитрит натрия — один раз', () => {
    const flagged = flaggedIngredients(SAUSAGE);
    const risks = flagged.map((item) => item.risk);
    expect(risks).toEqual([...risks].sort((a, b) => (a === 'red' ? 0 : 1) - (b === 'red' ? 0 : 1)));
    const nitrite = flagged.filter((item) => item.match?.key === 'E250');
    expect(nitrite).toHaveLength(1);
    // Смесь не повторяется, когда внутри уже назван сам нитрит.
    expect(flagged.some((item) => item.match?.key === 'nitrite-curing-salt')).toBe(false);
    expect(flagged.every((item) => item.match)).toBe(true);
    expect(flagged.map(ingredientTitle)).toEqual(expect.arrayContaining([expect.stringMatching(/^E250 · /)]));
  });

  it('пустой состав — пустая сводка', () => {
    expect(riskCounts([])).toEqual({ red: 0, yellow: 0, green: 0, unknown: 0 });
    expect(flaggedIngredients([])).toEqual([]);
  });
});
