import { buildSearchSql, ftsQuery, type ProductRow, rowToProduct } from './catalog-queries';

describe('ftsQuery', () => {
  it('ищет каждое слово как начало слова', () => {
    expect(ftsQuery('молоко фуд')).toBe('"молоко"* "фуд"*');
  });

  it('понимает казахские буквы', () => {
    expect(ftsQuery('сүт')).toBe('"сүт"*');
  });

  it('обезвреживает кавычки и операторы FTS', () => {
    // Без экранирования FTS5 принял бы это за оператор и упал бы с ошибкой.
    expect(ftsQuery('колбаса "NOT" -халал')).toBe('"колбаса"* "NOT"* "халал"*');
  });

  it.each(['', '   ', '!!!', '—'])('пустой запрос (%s) — null', (query) => {
    expect(ftsQuery(query)).toBeNull();
  });

  it('берёт не больше восьми слов', () => {
    expect(ftsQuery('а б в г д е ё ж з и')?.split(' ')).toHaveLength(8);
  });
});

describe('buildSearchSql', () => {
  it('без фильтров ищет только по тексту, лимит последним параметром', () => {
    const { sql, params } = buildSearchSql('"чай"*', {}, 30);
    expect(sql).toContain('products_fts MATCH ?');
    expect(sql).toContain('ORDER BY p.kz_rank, bm25(products_fts)');
    expect(params).toEqual(['"чай"*', 30]);
  });

  it('добавляет фильтры полки, халал и порогов', () => {
    const { sql, params } = buildSearchSql('"чай"*', { onKzShelf: true, halal: true, maxSugar: 5, maxSalt: 1 }, 10);
    expect(sql).toContain('p.on_kz_shelf = 1');
    expect(sql).toContain('p.is_halal = 1');
    expect(params).toEqual(['"чай"*', 5, 1, 10]);
  });

  it('исключает аллергены подзапросом с параметрами по числу кодов', () => {
    const { sql, params } = buildSearchSql('"печенье"*', { withoutAllergens: ['milk', 'gluten'] }, 5);
    expect(sql).toContain('a.allergen IN (?, ?)');
    expect(params).toEqual(['"печенье"*', 'milk', 'gluten', 5]);
  });
});

describe('rowToProduct', () => {
  const row: ProductRow = {
    barcode: '4870207314301',
    name_ru: 'Молоко 3,2%',
    name_kk: 'Сүт 3,2%',
    name_en: null,
    brand: 'Food Master',
    manufacturer: 'ТОО «ФудМастер»',
    quantity: '1 л',
    categories: 'молочные продукты',
    ingredients_text: 'нормализованное молоко',
    ingredients_lang: 'ru',
    allergen_tags: 'en:milk',
    trace_tags: '',
    image_front_url: 'https://images.openfoodfacts.org/front.jpg',
    energy_kcal_100g: 60,
    proteins_100g: 3,
    fat_100g: 3.2,
    saturated_fat_100g: 2,
    carbohydrates_100g: 4.7,
    sugars_100g: 4.7,
    fiber_100g: null,
    salt_100g: 0.1,
    nutriscore: 'c',
    nova_group: 1,
    is_halal: 1,
    halal_cert: 'KZ-HALAL',
    on_kz_shelf: 1,
    source: 'arbuz.kz',
  };

  it('собирает названия по языкам и метки аллергенов', () => {
    const product = rowToProduct(row);
    expect(product.name).toEqual({ ru: 'Молоко 3,2%', kk: 'Сүт 3,2%' });
    expect(product.allergenTags).toEqual(['en:milk']);
    expect(product.traceTags).toEqual([]);
    expect(product.isHalal).toBe(true);
    expect(product.onKzShelf).toBe(true);
    expect(product.nutriments.sugars).toBe(4.7);
  });

  it('пустые поля остаются пустыми, а не превращаются в выдумку', () => {
    const empty = rowToProduct({
      ...row,
      name_ru: null,
      name_kk: null,
      ingredients_text: null,
      nutriscore: null,
      nova_group: null,
      is_halal: null,
      energy_kcal_100g: null,
    });
    expect(empty.name).toEqual({});
    expect(empty.ingredientsText).toBeNull();
    expect(empty.nutriscore).toBeNull();
    expect(empty.novaGroup).toBeNull();
    expect(empty.isHalal).toBe(false);
    expect(empty.nutriments.energyKcal).toBeNull();
  });
});
