import dictionary from '../../assets/dictionary.json';
import { analyzeText, Lexicon } from './analysis';
import { type Fit, fitFor, type FitProfile } from './fit';
import type { CatalogFacts, DictionaryExport, Nutriments } from './types';

// Карточки собираются настоящим разбором состава на настоящем словаре — как в приложении.
const lexicon = Lexicon.fromExport(dictionary as DictionaryExport);

const EMPTY: FitProfile = { allergens: [], diets: [], avoid: [] };

const profile = (over: Partial<FitProfile>): FitProfile => ({ ...EMPTY, ...over });

const nutriments = (over: Partial<Nutriments> = {}): Nutriments => ({
  energyKcal: over.energyKcal ?? null,
  proteins: over.proteins ?? null,
  fat: over.fat ?? null,
  saturatedFat: over.saturatedFat ?? null,
  carbohydrates: over.carbohydrates ?? null,
  sugars: over.sugars ?? null,
  fiber: over.fiber ?? null,
  salt: over.salt ?? null,
});

const facts = (over: Omit<Partial<CatalogFacts>, 'nutriments'> & { nutriments?: Partial<Nutriments> }): CatalogFacts => ({
  nutriscore: null,
  novaGroup: null,
  isHalal: false,
  halalCert: null,
  onKzShelf: false,
  ...over,
  nutriments: nutriments(over.nutriments),
});

const card = (text: string, extra?: { facts?: CatalogFacts }) => ({
  ...analyzeText(text, lexicon, 'ru'),
  ...extra,
});

const codes = (fit: Fit) => fit.reasons.map((r) => `${r.source}:${r.code}`);

describe('нечего проверять — не обещаем', () => {
  it('пустой состав даёт «неизвестно», а не «подходит»', () => {
    const fit = fitFor(profile({ allergens: ['milk'] }), card(''));
    expect(fit.verdict).toBe('unknown');
    expect(fit.basis).toBe('none');
  });

  // Реальный случай из каталога: энергетик с составом «Dizziy coctail» получал «Подходит вам».
  it('нераспознанный состав — тоже «неизвестно»', () => {
    const fit = fitFor(profile({ allergens: ['milk'] }), card('Dizziy coctail'));
    expect(fit.basis).toBe('partial');
    expect(fit.verdict).toBe('unknown');
  });

  it('при неполном разборе найденный аллерген всё равно «не подходит»', () => {
    const product = card('Dizziy coctail, zorbex blend, quantum mix, молоко сухое');
    expect(product.classification.overall).toBe('unknown');
    const fit = fitFor(profile({ allergens: ['milk'] }), product);
    expect(fit.basis).toBe('partial');
    expect(fit.verdict).toBe('avoid');
  });

  it('одна разметка аллергенов без состава: найденное покажем, «подходит» не скажем', () => {
    const tagsOnly = { ...card(''), allergens: { contains: ['milk'], may_contain: [] } };
    expect(fitFor(profile({ allergens: ['milk'] }), tagsOnly).verdict).toBe('avoid');
    expect(fitFor(profile({ allergens: ['peanuts'] }), tagsOnly).verdict).toBe('unknown');
  });

  it('пустой профиль помечается — «вам» тогда не говорим', () => {
    const product = card('вода питьевая, соль');
    expect(fitFor(EMPTY, product).personalized).toBe(false);
    expect(fitFor(profile({ diets: ['vegan'] }), product).personalized).toBe(true);
  });

  it('оценка товара пробрасывается как есть', () => {
    const product = card('вода питьевая, соль, лимонная кислота');
    expect(fitFor(EMPTY, product).score).toBe(product.classification.score);
  });
});

describe('аллергии', () => {
  it('аллерген в составе — «не подходит»', () => {
    const fit = fitFor(profile({ allergens: ['milk'] }), card('свинина, вода, соль, молоко сухое'));
    expect(fit.verdict).toBe('avoid');
    expect(codes(fit)).toContain('allergen:milk');
  });

  it('следы аллергена — предупреждение, а не запрет', () => {
    const text = 'Состав: мука пшеничная, сахар. Может содержать следы орехов, кунжута, молока.';
    const fit = fitFor(profile({ allergens: ['milk'] }), card(text));
    expect(fit.verdict).toBe('caution');
    expect(codes(fit)).toContain('trace:milk');
  });

  it('чужой аллерген молчит', () => {
    const fit = fitFor(profile({ allergens: ['peanuts'] }), card('вода питьевая, соль, лимонная кислота'));
    expect(codes(fit)).toEqual([]);
    expect(fit.verdict).toBe('ok');
  });
});

describe('питание', () => {
  it('веган и молоко', () => {
    const fit = fitFor(profile({ diets: ['vegan'] }), card('молоко нормализованное, закваска, сахар 7%'));
    expect(fit.verdict).toBe('avoid');
    expect(codes(fit)).toContain('diet:vegan');
  });

  it('вегетарианец и свинина', () => {
    const fit = fitFor(profile({ diets: ['vegetarian'] }), card('свинина, вода, соль'));
    expect(fit.verdict).toBe('avoid');
    expect(fit.reasons[0]).toMatchObject({ code: 'vegetarian', detail: 'pork' });
  });

  it('халал и свинина', () => {
    const fit = fitFor(profile({ diets: ['halal'] }), card('свинина, вода, соль'));
    expect(fit.verdict).toBe('avoid');
    expect(fit.reasons[0]).toMatchObject({ code: 'halal', detail: 'pork' });
  });

  it('халал: отсутствие сертификата само по себе не повод предупреждать', () => {
    const fit = fitFor(profile({ diets: ['halal'] }), card('вода питьевая, соль, лимонная кислота'));
    expect(fit.verdict).toBe('ok');
    expect(fit.reasons).toEqual([]);
  });

  it('халал: сертификат показываем как отдельную строку, вердикт не портит', () => {
    const product = card('вода питьевая, соль', { facts: facts({ isHalal: true, halalCert: 'KZ-HALAL' }) });
    const fit = fitFor(profile({ diets: ['halal'] }), product);
    expect(fit.verdict).toBe('ok');
    expect(fit.reasons[0]).toMatchObject({ severity: 'info', code: 'halal', detail: 'KZ-HALAL' });
  });

  it('без глютена и пшеничная мука', () => {
    const fit = fitFor(profile({ diets: ['gluten_free'] }), card('мука пшеничная, сахар, соль'));
    expect(fit.verdict).toBe('avoid');
    expect(codes(fit)).toContain('diet:gluten_free');
  });

  it('без лактозы и сухое молоко', () => {
    const fit = fitFor(profile({ diets: ['lactose_free'] }), card('свинина, вода, молоко сухое'));
    expect(fit.verdict).toBe('avoid');
    expect(codes(fit)).toContain('diet:lactose_free');
  });
});

describe('чего избегать', () => {
  it('пальмовое масло', () => {
    const fit = fitFor(profile({ avoid: ['palm_oil'] }), card('сахар, масло пальмовое, E471'));
    expect(fit.verdict).toBe('caution');
    expect(fit.reasons.find((r) => r.code === 'palm_oil')).toMatchObject({ detail: 'palm-oil' });
  });

  it('сахар по цифре на 100 г — предупреждение с числом', () => {
    const product = card('вода, сахар', { facts: facts({ nutriments: { sugars: 45 } }) });
    const fit = fitFor(profile({ avoid: ['sugar'] }), product);
    expect(fit.reasons.find((r) => r.code === 'sugar')).toMatchObject({ source: 'nutrient', detail: '45' });
  });

  it('сахара мало — про состав всё равно скажем, но не цифрой', () => {
    const product = card('вода, сахар', { facts: facts({ nutriments: { sugars: 2 } }) });
    const fit = fitFor(profile({ avoid: ['sugar'] }), product);
    expect(fit.reasons.find((r) => r.code === 'sugar')).toMatchObject({ source: 'avoid', detail: 'sugar' });
  });

  it('соли больше порога FSA', () => {
    const product = card('вода, соль', { facts: facts({ nutriments: { salt: 2.1 } }) });
    const fit = fitFor(profile({ avoid: ['salt'] }), product);
    expect(fit.reasons.find((r) => r.code === 'salt')).toMatchObject({ source: 'nutrient', detail: '2.1' });
  });

  it('добавки считаются все, а красная делает вердикт строгим', () => {
    // E250 (нитрит натрия) — красная добавка в словаре, остальные три жёлтые или зелёные.
    const product = card('сахар, масло пальмовое, E471, E621, E211, E250');
    const fit = fitFor(profile({ avoid: ['additives'] }), product);
    const reason = fit.reasons.find((r) => r.code === 'additives')!;
    expect(Number(reason.detail)).toBeGreaterThanOrEqual(4);
    expect(product.classification.overall).toBe('red');
    expect(reason.severity).toBe('avoid');
    expect(fit.verdict).toBe('avoid');
  });

  it('без добавок в составе строка не появляется', () => {
    const fit = fitFor(profile({ avoid: ['additives'] }), card('вода питьевая, соль'));
    expect(codes(fit)).toEqual([]);
  });
});

describe('оценка состава', () => {
  it('красный состав не даёт сказать «подходит вам»', () => {
    const product = card('свинина, вода, соль, фиксатор окраски: нитрит натрия');
    expect(product.classification.overall).toBe('red');
    const fit = fitFor(EMPTY, product);
    expect(fit.verdict).toBe('caution');
    expect(codes(fit)).toEqual(['composition:red']);
  });

  it('если личная причина уже строгая, про состав отдельно не повторяем', () => {
    const fit = fitFor(profile({ diets: ['vegan'] }), card('молоко сухое, фиксатор окраски: нитрит натрия, сахар'));
    expect(fit.verdict).toBe('avoid');
    expect(codes(fit)).not.toContain('composition:red');
  });

  it('жёлтый состав сам по себе вердикт не портит', () => {
    const product = card('сахар, масло пальмовое, E471, E621');
    expect(product.classification.overall).toBe('yellow');
    expect(fitFor(EMPTY, product).verdict).toBe('ok');
  });
});

describe('порядок причин', () => {
  it('аллергия идёт раньше «чего избегать»', () => {
    const product = card('молоко сухое, масло пальмовое, сахар');
    const fit = fitFor(profile({ allergens: ['milk'], avoid: ['palm_oil', 'sugar'] }), product);
    expect(fit.reasons[0].source).toBe('allergen');
    expect(fit.verdict).toBe('avoid');
  });
});
