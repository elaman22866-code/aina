// Оценка NOVA по составу. Главная проверка — на настоящем каталоге: у 3 507 товаров есть группа
// от Open Food Facts, и наша оценка по тому же составу должна с ней совпадать.

import { existsSync } from 'node:fs';
import path from 'node:path';

import dictionary from '../../assets/dictionary.json';
import { analyzeText, Lexicon } from './analysis';
import { decodeEntities } from './catalog-queries';
import { additiveNova, estimateNova } from './nova';
import type { DictionaryExport } from './types';

const lexicon = Lexicon.fromExport(dictionary as DictionaryExport);
const estimate = (text: string) => {
  const analysis = analyzeText(text, lexicon, 'ru');
  return estimateNova(analysis.ingredients, analysis.classification.coverage);
};

describe('NOVA по составу', () => {
  it('группа добавки по Е-номеру', () => {
    expect(['E129', 'E211', 'E300', 'E322', 'E330', 'E415', 'E471', 'E500', 'E621', 'E951', 'E1422', 'E290', 'E941'].map(additiveNova)).toEqual(
      [4, 3, 3, 4, 3, 4, 4, 3, 4, 4, 4, null, null],
    );
  });

  it('ароматизатор, эмульгатор, мальтодекстрин — ультрапереработка, и экран узнаёт почему', () => {
    const result = estimate('Сахар, мука пшеничная, масло подсолнечное, эмульгатор E471, ароматизатор ванилин, соль');
    expect(result?.group).toBe(4);
    expect(result?.markers).toEqual(expect.arrayContaining(['E471']));
    expect(estimate('Молоко нормализованное, мальтодекстрин')?.group).toBe(4);
  });

  it('соль, сахар, уксус, консервант — обработанный продукт', () => {
    expect(estimate('Огурцы, вода, соль, сахар, уксус')?.group).toBe(3);
    expect(estimate('Молоко, закваска, консервант: сорбат калия')?.group).toBe(3);
  });

  it('один кулинарный ингредиент — группа 2, нетронутый продукт — группа 1', () => {
    expect(estimate('Масло подсолнечное рафинированное')?.group).toBe(2);
    expect(estimate('Молоко')?.group).toBe(1);
  });

  it('не утверждает отсутствие признаков в нераспознанном составе', () => {
    expect(estimate('Ксилопия эфиопская, тамаринд, асафетида')).toBeNull();
    expect(estimateNova([], 1)).toBeNull();
  });
});

const CATALOG = path.join(__dirname, '../../assets/catalog.db');
type Db = { prepare: (sql: string) => { all: (...p: unknown[]) => unknown[] } };

function openCatalog(): Db | null {
  if (!existsSync(CATALOG)) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (p: string, o?: object) => Db };
    return new DatabaseSync(CATALOG, { readOnly: true });
  } catch {
    return null;
  }
}

const db = openCatalog();
(db ? describe : describe.skip)('NOVA по составу против Open Food Facts (assets/catalog.db)', () => {
  it('совпадает с группой Open Food Facts', () => {
    const rows = db!
      .prepare('SELECT ingredients_text AS text, nova_group AS nova FROM products WHERE nova_group IS NOT NULL AND ingredients_text IS NOT NULL')
      .all() as { text: string; nova: number }[];
    const confusion: Record<string, number> = {};
    let same = 0;
    let decided = 0;
    let ultraTruth = 0;
    let ultraFound = 0;
    for (const row of rows) {
      const result = estimate(decodeEntities(row.text) ?? '');
      const key = `${row.nova}→${result?.group ?? '?'}`;
      confusion[key] = (confusion[key] ?? 0) + 1;
      if (result) {
        decided += 1;
        if (result.group === row.nova) same += 1;
      }
      if (row.nova === 4) {
        ultraTruth += 1;
        if (result?.group === 4) ultraFound += 1;
      }
    }
    console.log(
      `товаров ${rows.length}, оценено ${decided}, совпало ${same} (${((same / decided) * 100).toFixed(1)}%), ` +
        `группа 4 найдена у ${ultraFound} из ${ultraTruth}\n` +
        Object.entries(confusion)
          .sort()
          .map(([k, n]) => `${k}: ${n}`)
          .join(', '),
    );
    // На 01.10.2026: оценено 92% товаров, совпало 92,8%, группа 4 найдена у 96,7%. Остальные
    // расхождения — в основном ароматизаторы и лецитин, которых Open Food Facts не узнал в русском тексте.
    expect(decided / rows.length).toBeGreaterThan(0.85);
    expect(same / decided).toBeGreaterThan(0.9);
    expect(ultraFound / ultraTruth).toBeGreaterThan(0.95);
  });
});
