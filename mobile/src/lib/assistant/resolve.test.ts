import { additiveMatches, productTerms, stem, TermResolver, withImplied } from './resolve';
import { DICTIONARY, LEXICON } from './test-support';

const resolver = new TermResolver(LEXICON, DICTIONARY, 'ru');

describe('основа слова для поиска', () => {
  it.each([
    ['колбасу', 'колбас'],
    ['колбаса', 'колбас'],
    ['йогурты', 'йогурт'],
    ['шоколада', 'шоколад'],
    ['сыры', 'сыр'],
    ['соки', 'сок'],
    ['вода', 'вода'],
    ['йогуртты', 'йогурт'],
    ['chocolates', 'chocolate'],
    ['шұжықтар', 'шұжықтар'],
  ])('%s → %s', (word, expected) => {
    expect(stem(word)).toBe(expected);
  });
});

describe('запрос к каталогу', () => {
  it('каждое слово — основой', () => {
    expect(productTerms('Халал колбаса')).toEqual([['халал'], ['колбас']]);
  });

  it('казахские и английские слова ищутся заодно и по-русски', () => {
    expect(productTerms('шұжықтар')).toEqual([['шұжық', 'колбас', 'сосиск']]);
    expect(productTerms('dark chocolate')).toEqual([['dark'], ['chocolate', 'шоколад']]);
  });

  it('без слов — поиск только по фильтрам', () => {
    expect(productTerms('')).toBeNull();
    expect(productTerms('  ,!  ')).toBeNull();
  });
});

describe('что исключить', () => {
  const keysOf = (term: string) => {
    const resolved = resolver.resolve(term);
    return resolved && resolved.kind !== 'allergen' ? resolved.keys : null;
  };

  it('ингредиент в любом падеже, вместе с родственными', () => {
    expect(keysOf('пальмового масла')).toEqual(expect.arrayContaining(['palm-oil', 'palm-kernel-oil']));
    expect(keysOf('palm oil')).toEqual(expect.arrayContaining(['palm-oil']));
    expect(keysOf('пальма майы')).toEqual(expect.arrayContaining(['palm-oil']));
    expect(keysOf('сахара')).toEqual(expect.arrayContaining(['sugar', 'glucose-syrup']));
  });

  it('аллерген узнаётся по основе слова', () => {
    expect(resolver.resolve('глютена')).toMatchObject({ kind: 'allergen', code: 'gluten', label: 'Глютен' });
    expect(resolver.resolve('орехов')).toMatchObject({ kind: 'allergen', code: 'tree_nuts' });
    expect(resolver.resolve('арахиса')).toMatchObject({ kind: 'allergen', code: 'peanuts' });
    expect(resolver.resolve('сүт')).toMatchObject({ kind: 'allergen', code: 'milk' });
  });

  it('непереносимость лактозы исключает и молочное', () => {
    expect(resolver.resolve('лактозы')).toMatchObject({ kind: 'allergen', code: 'lactose' });
    expect(withImplied(['lactose'])).toEqual(expect.arrayContaining(['lactose', 'milk']));
  });

  it('добавка по коду и по названию', () => {
    expect(resolver.resolve('E621')).toMatchObject({ kind: 'additive', keys: ['E621'] });
    expect(resolver.resolve('Е 621')).toMatchObject({ kind: 'additive', keys: ['E621'] });
    expect(resolver.resolve('глутамата натрия')).toMatchObject({ kind: 'additive', keys: ['E621'] });
  });

  it('группы добавок — диапазоны кодов', () => {
    expect(keysOf('красителей')).toEqual(['E100-E199']);
    expect(keysOf('консервантов')).toEqual(['E200-E299']);
    expect(keysOf('добавок')).toEqual(['*']);
    // «Добавленного сахара» — это сахар, а не «все добавки».
    expect(keysOf('добавленного')).not.toEqual(['*']);
  });

  it('незнакомое слово не угадываем', () => {
    expect(resolver.resolve('кракозябра')).toBeNull();
    expect(resolver.resolve('')).toBeNull();
    // Похоже на код, но такого нет — не «почти E999».
    expect(resolver.resolve('E9999')).toBeNull();
  });

  it('уверенность: целиком или по части', () => {
    expect(resolver.judge('palm oil')).toBe('exact');
    expect(resolver.judge('palm')).toBe('fuzzy');
    expect(resolver.judge('глютена')).toBe('exact');
    expect(resolver.judge('глютена хлеб')).toBe('fuzzy');
    expect(resolver.judge('E621')).toBe('exact');
    expect(resolver.judge('кракозябра')).toBeNull();
  });

  it('код добавки подходит под ключ исключения', () => {
    expect(additiveMatches('*', 'E100')).toBe(true);
    expect(additiveMatches('E200-E299', 'E211')).toBe(true);
    expect(additiveMatches('E200-E299', 'E300')).toBe(false);
    expect(additiveMatches('E160-E169', 'E160a')).toBe(true);
    expect(additiveMatches('E621', 'e621')).toBe(true);
  });
});
