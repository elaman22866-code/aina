import { labelCompleteness } from './labeling';
import type { ProductCard } from './types';

const base: ProductCard = {
  id: 'x',
  barcode: '4870000000000',
  name: 'Кефир 2,5%',
  brand: 'Бренд',
  quantity: '900 мл',
  source: 'off',
  images: { front: 'https://example.kz/a.jpg' },
  classification: { score: 90, overall: 'green', counts: {}, coverage: 1, highlights: [] },
  ingredients: [],
  ingredients_text: 'молоко нормализованное, закваска',
  allergens: { contains: ['milk'], may_contain: [] },
  dictionary_version: '1',
  facts: {
    nutriments: { energyKcal: 50, proteins: 3, fat: 2.5, saturatedFat: null, carbohydrates: 4, sugars: null, fiber: null, salt: null },
    nutriscore: null,
    novaGroup: null,
    isHalal: false,
    halalCert: null,
    onKzShelf: true,
    manufacturer: 'ТОО «Молоко»',
  },
};

describe('полнота сведений', () => {
  it('полная карточка — все 7 пунктов', () => {
    expect(labelCompleteness(base)).toMatchObject({ present: 7, total: 7 });
  });

  it('без состава нет и сведений об аллергенах, без КБЖУ — пищевой ценности', () => {
    const card = { ...base, ingredients_text: null, allergens: { contains: [], may_contain: [] }, facts: { ...base.facts!, nutriments: null } };
    const missing = labelCompleteness(card).items.filter((i) => !i.present).map((i) => i.key);
    expect(missing).toEqual(['ingredients', 'allergens', 'nutrition']);
  });

  it('плохо разобранный состав без разметки — сведений об аллергенах нет', () => {
    const card = { ...base, allergens: { contains: [], may_contain: [] }, classification: { ...base.classification, coverage: 0.5 } };
    expect(labelCompleteness(card).items.find((i) => i.key === 'allergens')?.present).toBe(false);
  });
});
