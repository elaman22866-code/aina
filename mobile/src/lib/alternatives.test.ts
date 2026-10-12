import { existsSync } from 'node:fs';
import path from 'node:path';

import dictionary from '../../assets/dictionary.json';
import { pickAlternatives, productType, sameTypeProducts, type Scored, typeStem } from './alternatives';
import { Lexicon } from './analysis';
import { cardFromOff } from './card';
import type { CatalogProduct } from './catalog';
import { type ProductRow, rowToProduct } from './catalog-queries';
import { fold } from './categories';
import type { FitProfile } from './fit';
import type { DictionaryExport } from './types';

const lexicon = Lexicon.fromExport(dictionary as DictionaryExport);
const NOBODY: FitProfile = { allergens: [], diets: [], avoid: [] };

describe('тип товара', () => {
  it('главное слово названия, после прилагательного — существительное', () => {
    expect(productType('Шоколад молочный Рахат 100 г')).toBe('шоколад');
    expect(productType('Молочный шоколад Alpen Gold')).toBe('шоколад');
    expect(productType('Жевательные конфеты Fruittella')).toBe('конфеты');
    expect(productType('Мини-пицца Мираторг карбонара')).toBe('пицца');
    expect(productType(null)).toBeNull();
  });
  it('основа без окончания: формы одного слова совпадают, разные слова — нет', () => {
    expect(typeStem('конфеты')).toBe(typeStem('конфета'));
    expect(typeStem('печенье')).toBe(typeStem('печенья'));
    expect(typeStem(fold('йогурт'))).toBe('иогурт');
    expect(typeStem('сыр')).not.toBe(typeStem('сырок'));
    expect(typeStem('вода')).not.toBe(typeStem('водка'));
    expect(typeStem('чаи')).toBe('чаи');
  });
});

const product = (barcode: string, name: string, ingredients: string, extra: Partial<CatalogProduct> = {}): CatalogProduct => ({
  barcode,
  name: { ru: name },
  brand: extra.brand ?? null,
  quantity: null,
  ingredientsText: ingredients,
  allergenTags: [],
  traceTags: [],
  imageFrontUrl: null,
  manufacturer: null,
  categories: null,
  ingredientsLang: 'ru',
  nutriments: {} as CatalogProduct['nutriments'],
  nutriscore: null,
  novaGroup: null,
  isHalal: false,
  halalCert: null,
  onKzShelf: true,
  source: null,
  ...extra,
});

const scored = (p: CatalogProduct): Scored => ({ card: cardFromOff(p, lexicon, 'ru'), product: p });

describe('pickAlternatives', () => {
  const plain = scored(product('1', 'Йогурт классический', 'молоко нормализованное, закваска'));
  const withMilkTwin = scored(product('2', 'Йогурт классический', 'молоко нормализованное, закваска', { barcode: '2' }));
  const colored = scored(product('3', 'Йогурт клубничный', 'молоко, сахар, краситель кармин, ароматизатор'));
  const current = { name: colored.card.name, ...colored.card.classification };

  it('лучше текущего, по убыванию оценки, фасовки одного товара — один раз', () => {
    const picked = pickAlternatives(current, [colored, plain, withMilkTwin], NOBODY);
    expect(current.score).not.toBeNull();
    expect(picked.map((a) => a.barcode)).toEqual(['1']);
    expect(picked[0].score).toBeGreaterThan(current.score!);
  });
  it('товар с вашим аллергеном заменой не предлагается', () => {
    expect(pickAlternatives(current, [plain], { allergens: ['milk'], diets: [], avoid: [] })).toEqual([]);
  });
  it('без оценки текущего товара сравнивать не с чем', () => {
    expect(pickAlternatives({ name: 'Йогурт', score: null, overall: 'unknown' }, [plain], NOBODY)).toEqual([]);
  });
  it('из лучших выше тот, что ближе названием', () => {
    const greek = scored(product('7', 'Йогурт греческий', 'молоко нормализованное, закваска'));
    const strawberry = scored(product('8', 'Йогурт клубничный без добавок', 'молоко, клубника'));
    const picked = pickAlternatives(current, [greek, strawberry], NOBODY);
    expect(picked.map((a) => a.barcode)).toEqual(['8', '7']);
  });
  it('соседи того же типа: свой штрихкод и товар без состава не берутся', () => {
    const found = [product('1', 'Йогурт питьевой', 'молоко'), product('9', 'Йогурты для детей', 'молоко'), product('5', 'Йогуртовый торт', 'мука'), product('6', 'Йогурт', '')];
    const stem = typeStem(productType('Йогурт клубничный')!);
    expect(sameTypeProducts(found, '1', stem).map((p) => p.barcode)).toEqual(['9']);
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
(db ? describe : describe.skip)('замены на настоящем каталоге (assets/catalog.db)', () => {
  it('у заметной доли спорных товаров есть замена того же типа и с оценкой выше', () => {
    const all = (db!.prepare('SELECT * FROM products WHERE ingredients_text IS NOT NULL ORDER BY kz_rank').all() as ProductRow[]).map(rowToProduct);
    const folded = all.map((p) => fold(p.name.ru ?? p.name.kk ?? ''));
    // Как FTS: слово названия начинается с основы. Порядок — по популярности в Казахстане.
    const search = (stem: string) => all.filter((_, i) => folded[i].split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(stem))).slice(0, 300);

    const sample = all.filter((_, i) => i % 40 === 0).map(scored).filter(({ card }) => card.classification.overall === 'yellow' || card.classification.overall === 'red');
    let withAlternatives = 0;
    const examples: string[] = [];
    for (const { card } of sample) {
      const type = productType(card.name);
      if (!type) continue;
      const stem = typeStem(type);
      const neighbours = sameTypeProducts(search(stem), card.barcode, stem).slice(0, 60).map(scored);
      const picked = pickAlternatives({ name: card.name, ...card.classification }, neighbours, NOBODY);
      for (const alt of picked) {
        expect(alt.score).toBeGreaterThanOrEqual(card.classification.score! + 5);
        expect(typeStem(productType(alt.name)!)).toBe(stem);
      }
      if (picked.length) {
        withAlternatives += 1;
        if (examples.length < 12) examples.push(`${card.name} (${card.classification.score}) → ${picked.slice(0, 2).map((a) => `${a.name} (${a.score})`).join('; ')}`);
      }
    }
    console.log(`спорных в выборке ${sample.length}, с заменой ${withAlternatives}\n${examples.join('\n')}`);
    expect(withAlternatives / sample.length).toBeGreaterThan(0.3);
  });
});
