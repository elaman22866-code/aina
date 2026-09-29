// Инструменты ассистента на настоящем каталоге (assets/catalog.db) и словаре.
// Каталога нет — тесты пропускаются (его собирает `npm run catalog`).

import { normalizeText } from '../analysis/text';
import { readIngredients } from '../fit';
import { openTestCatalog, testContext } from './test-support';
import { createAssistantTools, readSearchArgs } from './tools';

const catalog = openTestCatalog();
const describeCatalog = catalog ? describe : describe.skip;

describeCatalog('инструменты ассистента', () => {
  const tools = createAssistantTools(testContext(catalog!));
  const run = async (name: string, input: Record<string, unknown>) => {
    const outcome = await tools.run(name, input);
    return { ...outcome, json: JSON.parse(outcome.content) };
  };
  const args = (input: Record<string, unknown>) => readSearchArgs(input);

  it('«шоколад без пальмового масла»: только проверенные составы без пальмы', async () => {
    const started = Date.now();
    const result = await tools.search(args({ query: 'шоколад', exclude: ['пальмового масла'], limit: 10 }));
    expect(Date.now() - started).toBeLessThan(5000);

    expect(result.products.length).toBeGreaterThan(0);
    for (const card of result.products) {
      const { keys } = readIngredients(card.ingredients);
      expect(keys.has('palm-oil')).toBe(false);
      expect(keys.has('palm-kernel-oil')).toBe(false);
      expect(normalizeText(card.ingredients_text ?? '')).not.toMatch(/пальм/);
      // «Без» — только для разобранного состава: неразобранный мог бы скрывать пальму.
      expect(card.classification.overall).not.toBe('unknown');
    }
    expect(result.exclusions[0].resolved).toMatchObject({ kind: 'ingredient', label: 'пальмовое масло' });
  });

  it('«халал колбаса в Казахстане»: оба фильтра соблюдены', async () => {
    const { json, products } = await run('search_products', { query: 'колбаса', halal: true, on_kz_shelf: true });
    expect(products.length).toBeGreaterThan(0);
    for (const product of json.products) {
      expect(product.halal).toBe(true);
      expect(product.on_kz_shelf).toBe(true);
    }
    expect(json.conditions).toMatchObject({ halal: true, on_kz_shelf: true });
  });

  it('без слов, только с фильтром — просмотр каталога', async () => {
    const result = await tools.search(args({ halal: true, limit: 3 }));
    expect(result.products).toHaveLength(3);
    expect(result.products.every((c) => c.facts?.isHalal)).toBe(true);
  });

  it('аллерген исключается строго: ни «содержит», ни «может содержать»', async () => {
    const result = await tools.search(args({ query: 'печенье', exclude: ['глютен'], limit: 10 }));
    for (const card of result.products) {
      expect(card.allergens.contains).not.toContain('gluten');
      expect(card.allergens.may_contain).not.toContain('gluten');
    }
  });

  it('свои аллергены берутся из профиля, модели их не показываем', async () => {
    const own = createAssistantTools(testContext(catalog!, { profile: { allergens: ['milk'], diets: [], avoid: [] } }));
    const outcome = await own.run('search_products', { query: 'шоколад', exclude_my_allergens: true });
    const json = JSON.parse(outcome.content);
    expect(outcome.content).not.toMatch(/milk|молок/i);
    expect(json.conditions.exclude_my_allergens).toBe(true);
    for (const { barcode } of json.products) {
      const found = await own.getProduct(barcode);
      expect(found!.card.allergens.contains).not.toContain('milk');
    }
  });

  it('лимит сахара: товар без цифры сахара не проходит', async () => {
    const result = await tools.search(args({ query: 'йогурт', max_sugar_g: 5, limit: 10 }));
    for (const card of result.products) {
      expect(card.facts?.nutriments?.sugars).not.toBeNull();
      expect(card.facts!.nutriments!.sugars!).toBeLessThanOrEqual(5);
    }
  });

  it('непонятное исключение не угадывается, а возвращается модели', async () => {
    const { json } = await run('search_products', { query: 'шоколад', exclude: ['кракозябра'] });
    expect(json.not_understood).toEqual(['кракозябра']);
  });

  it('товар по штрихкоду: состав, оценка, аллергены; неизвестный — found: false', async () => {
    const { json: found } = await run('search_products', { query: 'шоколад', limit: 1 });
    const barcode = found.products[0].barcode;

    const { json, products } = await run('get_product', { barcode });
    expect(json).toMatchObject({ found: true, barcode });
    expect(json.rating).toMatch(/green|yellow|red|unknown/);
    expect(typeof json.ingredients).toBe('string');
    expect(products).toEqual([expect.objectContaining({ barcode })]);

    const missing = await run('get_product', { barcode: '0000000000000' });
    expect(missing.json).toEqual({ found: false, barcode: '0000000000000' });
  });

  it('«для вас» появляется только при заполненном профиле', async () => {
    // Первым может найтись кокосовое молоко — берём товар, где молоко действительно есть.
    const { products } = await tools.search(args({ query: 'молоко', limit: 5 }));
    const barcode = products.find((c) => c.allergens.contains.includes('milk'))!.barcode;
    expect((await run('get_product', { barcode })).json.for_you).toBeUndefined();

    const own = createAssistantTools(testContext(catalog!, { profile: { allergens: ['milk'], diets: [], avoid: [] } }));
    const json = JSON.parse((await own.run('get_product', { barcode })).content);
    expect(json.for_you).toMatchObject({ verdict: 'avoid' });
    expect(json.for_you.reasons.join(' ')).toMatch(/Молоко/);
  });

  it('добавка по коду и по названию', async () => {
    const { json } = await run('explain_additive', { code: 'E621' });
    expect(json).toMatchObject({ found: true, kind: 'additive', code: 'E621', rating: 'yellow' });
    expect(json.name).toMatch(/глутамат/);
    expect(json.reason).toMatch(/EFSA/);

    expect((await run('explain_additive', { code: 'пальмовое масло' })).json).toMatchObject({ found: true, kind: 'ingredient' });
    expect((await run('explain_additive', { code: 'E9999' })).json).toMatchObject({ found: false });
  });

  it('сравнение двух товаров', async () => {
    const { json: found } = await run('search_products', { query: 'йогурт', limit: 2 });
    const barcodes = found.products.map((p: { barcode: string }) => p.barcode);
    const { json, products } = await run('compare_products', { barcodes: [...barcodes, '0000000000000'] });
    expect(json.products).toHaveLength(2);
    expect(json.not_found).toEqual(['0000000000000']);
    expect(products).toHaveLength(2);
  });

  it('ошибки аргументов — ответ с isError, а не исключение', async () => {
    expect((await tools.run('search_products', {})).isError).toBe(true);
    expect((await tools.run('compare_products', { barcodes: ['1'] })).isError).toBe(true);
    expect((await tools.run('drop_database', {})).isError).toBe(true);
  });

  it('аргументы модели приводятся к допустимым', () => {
    expect(readSearchArgs({ query: 42, limit: 500, max_sugar_g: -3, exclude: ['a', 7, ''] })).toMatchObject({
      query: '',
      limit: 10,
      maxSugar: 0,
      exclude: ['a'],
    });
  });
});
