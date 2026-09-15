import { parseOffProduct } from './off';

describe('parseOffProduct', () => {
  it('предпочитает русский текст состава и имя на языках приложения', () => {
    const product = parseOffProduct({
      code: '4870001234565',
      lang: 'kk',
      product_name: 'Main',
      product_name_kk: ' Печенье ',
      brands: 'Рахат, Rakhat',
      ingredients_text: 'sugar',
      ingredients_text_en: 'flour, sugar',
      ingredients_text_ru: 'мука, сахар',
      allergens_tags: ['en:gluten', 42],
      traces_tags: ['en:nuts'],
      image_front_url: 'https://images.openfoodfacts.org/front.jpg',
    });
    expect(product).toEqual({
      barcode: '4870001234565',
      name: { kk: 'Печенье' },
      brand: 'Рахат',
      quantity: null,
      ingredientsText: 'мука, сахар',
      imageFrontUrl: 'https://images.openfoodfacts.org/front.jpg',
      allergenTags: ['en:gluten'],
      traceTags: ['en:nuts'],
    });
  });

  it('берёт общее имя и текст, если языковых полей нет', () => {
    const product = parseOffProduct({ code: '1', lang: 'fr', product_name: 'Biscuit', ingredients_text: ' farine ' });
    expect(product.name).toEqual({ en: 'Biscuit' });
    expect(product.ingredientsText).toBe('farine');
    expect(product.brand).toBeNull();
  });
});
