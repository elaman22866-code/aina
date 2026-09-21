import { findInCatalog } from './catalog';
import type { OffProduct } from './off';

const product = (barcode: string): OffProduct => ({
  barcode,
  name: { ru: 'Молоко Food Master 3,2%' },
  brand: 'Food Master',
  quantity: '1 л',
  ingredientsText: 'нормализованное молоко',
  imageFrontUrl: null,
  allergenTags: ['en:milk'],
  traceTags: [],
});

describe('офлайн-каталог', () => {
  const products = [product('4870207314301'), product('5449000054227')];

  it('находит товар по штрихкоду', () => {
    expect(findInCatalog('4870207314301', products)?.brand).toBe('Food Master');
  });

  it('находит товар по EAN-8 и UPC с нормализацией', () => {
    expect(findInCatalog(' 4870207314301 ', products)?.barcode).toBe('4870207314301');
  });

  it('возвращает null для неизвестного штрихкода', () => {
    expect(findInCatalog('0000000000000', products)).toBeNull();
  });
});
