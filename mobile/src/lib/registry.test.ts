// Числа сверены с исходным дашбордом-артефактом: его логика, запущенная на его же данных,
// даёт те же итоги, места, полосы и порядок записей.

import {
  categoriesChart,
  countriesChart,
  countryCounts,
  countryFocus,
  filterOptions,
  findProducers,
  isDangerous,
  kpis,
  label,
  MAP_BINS,
  mapBin,
  monthDelta,
  NO_FILTERS,
  normalizeName,
  offenders,
  paginate,
  placeName,
  producerName,
  producersChart,
  producerSummary,
  REGISTRY,
  regionsChart,
  registryRecords,
  type RegistryFilters,
  repeatOffenderCount,
  searchKey,
  searchProducers,
  selectRecords,
  sortRecords,
  topProducers,
  UNKNOWN_COUNTRY,
  violationsChart,
  yearComparison,
} from './registry';

const UNKNOWN = 'Производитель не указан';
const records = registryRecords();
const select = (patch: Partial<RegistryFilters> = {}) => selectRecords(records, { ...NO_FILTERS, ...patch }, UNKNOWN);
const names = (ids: number[]) => ids.map((id) => producerName(id));
const countryId = (name: string) => REGISTRY.countries.ru.indexOf(name);
const ru = (kind: 'categories' | 'regions' | 'countries', id: number) => label(kind, id, 'ru');
const byTotal = { key: 'total', dir: -1 } as const;

describe('данные реестра', () => {
  it('содержит обе выгрузки: 2025 и 2026', () => {
    expect(records).toHaveLength(3793);
    expect(select({ year: 2025 }).rows).toHaveLength(2480);
    expect(select({ year: 2026 }).rows).toHaveLength(1313);
  });

  it('у записей есть место отбора и полное название продукции', () => {
    expect(REGISTRY.places).toHaveLength(1753);
    // Одна запись в реестре без места и протокола — так в самой выгрузке.
    expect(records.filter((r) => !placeName(r.place))).toHaveLength(1);
    // Раньше названия обрезались до 120 знаков — теперь целиком.
    expect(Math.max(...records.map((r) => r.product.length))).toBe(160);
  });

  it('у каждой подписи есть перевод', () => {
    for (const kind of ['categories', 'regions', 'countries'] as const) {
      const count = REGISTRY[kind].ru.length;
      expect(REGISTRY[kind].kk).toHaveLength(count);
      expect(REGISTRY[kind].en).toHaveLength(count);
    }
  });

  it('у стран есть коды для карты, кроме неустановленной', () => {
    expect(REGISTRY.countries.ru[UNKNOWN_COUNTRY]).toBe('Не установлена');
    expect(REGISTRY.iso[UNKNOWN_COUNTRY]).toBe('');
    expect(REGISTRY.iso).toHaveLength(REGISTRY.countries.ru.length);
    expect(REGISTRY.iso.slice(1).every((code) => /^[A-Z]{2}$/.test(code))).toBe(true);
    expect(REGISTRY.iso[countryId('Казахстан')]).toBe('KZ');
  });

  it('списки фильтров: частые выше, неустановленной страны нет', () => {
    const options = filterOptions(records);
    expect(options.countries).toHaveLength(49);
    expect(options.countries).not.toContain(UNKNOWN_COUNTRY);
    expect(ru('countries', options.countries[0])).toBe('Россия');
    expect(ru('categories', options.categories[0])).toBe('Кондитерские и хлебобулочные');
    expect(options.regions).toHaveLength(21);
  });
});

describe('итоги', () => {
  it('за оба года', () => {
    const { rows, base } = select();
    expect(kpis(rows)).toEqual({
      records: 3793,
      producers: 1120,
      repeatOffenders: 148,
      unknownProducer: 875,
      dangerous: 447,
      violations: { label: 3202, phys: 252, micro: 257, safety: 135, fake: 58 },
    });
    const all = monthDelta(base)!;
    expect(all.before).toBeCloseTo(206.667, 3);
    expect(all.after).toBeCloseTo(164.125, 3);
    expect(all.change).toBeCloseTo(-0.20585, 4);
    expect(monthDelta(base, isDangerous)!.change).toBeCloseTo(-0.20377, 4);
  });

  it('злостные считаются внутри года, годы не складываются', () => {
    const y2025 = kpis(select({ year: 2025 }).rows);
    const y2026 = kpis(select({ year: 2026 }).rows);
    expect([y2025.producers, y2025.repeatOffenders, y2025.unknownProducer, y2025.dangerous]).toEqual([737, 121, 585, 292]);
    expect([y2026.producers, y2026.repeatOffenders, y2026.unknownProducer, y2026.dangerous]).toEqual([558, 77, 290, 155]);
    expect(y2025.repeatOffenders + y2026.repeatOffenders).toBeGreaterThan(148);
  });

  it('изменения к 2025 нет, если в 2025 таких записей не было', () => {
    expect(monthDelta(select({ year: 2026 }).rows)).toBeNull();
  });
});

describe('поиск и фильтры', () => {
  it('ищет по продукции, магазину и номеру протокола без учёта регистра', () => {
    expect(select({ query: 'Молоко' }).rows).toHaveLength(135);
    expect(select({ query: 'МАГНУМ' }).rows).toHaveLength(6);
    expect(select({ query: '2250001024283561' }).rows).toHaveLength(1);
  });

  it('«не указан» находит записи без производителя', () => {
    expect(select({ query: 'не указан' }).rows).toHaveLength(876);
  });

  it('фильтры складываются', () => {
    expect(select({ country: countryId('Россия'), violation: 'fake' }).rows).toHaveLength(10);
  });

  it('карта видит все страны при выбранной стране, остальные части — только её', () => {
    const russia = countryId('Россия');
    const s = select({ country: russia });
    expect(s.rows.every((r) => r.country === russia)).toBe(true);
    expect(countryCounts(s.map)).toHaveLength(49);
  });

  it('«ё» и «е» в поиске одинаковы', () => {
    expect(searchKey('  Ёлка ')).toBe('елка');
  });
});

describe('злостные нарушители', () => {
  it('148 производителей, столбцы как в исходном дашборде', () => {
    const { rows, base } = select();
    const list = offenders(rows, base, null, byTotal, 'ru');
    expect(list).toHaveLength(148);
    const first = list[0];
    expect(producerName(first.producer)).toBe('ТОО «Масло-Дел» (Казахстан)');
    expect([first.place, first.y2025, first.y2026, first.total]).toEqual([1, 112, 28, 140]);
    expect(first.violations).toEqual([10, 71, 20, 30, 26]);
    expect(ru('countries', first.country!)).toBe('Казахстан');
    expect(first.categories.map((c) => ru('categories', c))).toEqual(['Молочная продукция', 'Масложировая']);
    expect([first.both, first.severe]).toEqual([true, true]);
    expect(names(list.slice(1, 5).map((o) => o.producer))).toEqual([
      'Южморрыбфлот',
      'Эйч энд Эн',
      'Приосколье',
      'ООО «Маслодел» (Россия)',
    ]);
    expect(list[1].severe).toBe(false);
  });

  it('при равном числе записей место общее', () => {
    const { rows, base } = select();
    const places = offenders(rows, base, null, byTotal, 'ru').map((o) => o.place);
    expect(places.slice(0, 25)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 14, 14, 16, 17, 17, 19, 19, 21, 22, 23, 23, 23]);
  });

  it('в выбранном году — свои злостные, а столбцы лет по-прежнему за оба года', () => {
    const { rows, base } = select({ year: 2026 });
    const list = offenders(rows, base, 2026, byTotal, 'ru');
    expect(list).toHaveLength(77);
    expect(names(list.slice(0, 3).map((o) => o.producer))).toEqual(['ТОО «Масло-Дел» (Казахстан)', 'Южморрыбфлот', 'Приосколье']);
    expect([list[0].total, list[0].y2025, list[0].y2026]).toEqual([28, 112, 28]);
  });

  it('сортирует по названию', () => {
    const { rows, base } = select();
    const list = offenders(rows, base, null, { key: 'name', dir: 1 }, 'ru');
    expect(names(list.slice(0, 3).map((o) => o.producer))).toEqual(['Агрокомбинат Дзержинский', 'Азамат', 'Азиано']);
    // Место не зависит от сортировки
    const leader = list.find((o) => o.place === 1)!;
    expect(producerName(leader.producer)).toBe('ТОО «Масло-Дел» (Казахстан)');
  });
});

describe('графики', () => {
  const { rows, base } = select();

  it('виды нарушений по убыванию, доля от числа записей', () => {
    const chart = violationsChart(rows);
    expect(chart.map((v) => [v.key, v.count])).toEqual([
      ['label', 3202],
      ['micro', 257],
      ['phys', 252],
      ['safety', 135],
      ['fake', 58],
    ]);
    expect(chart[0].share).toBeCloseTo(3202 / 3793, 6);
  });

  it('области: опасная часть полосы', () => {
    expect(regionsChart(rows).slice(0, 3).map((r) => [ru('regions', r.id), r.total, r.dangerous])).toEqual([
      ['Жамбылская', 592, 51],
      ['Атырауская', 437, 37],
      ['г. Алматы', 403, 49],
    ]);
  });

  it('топ-15 производителей: полосы по видам длиннее числа записей', () => {
    const chart = producersChart(rows);
    expect(chart.items).toHaveLength(15);
    expect(chart.items.slice(0, 3).map((p) => [producerName(p.id), p.total])).toEqual([
      ['ТОО «Масло-Дел» (Казахстан)', 140],
      ['Южморрыбфлот', 120],
      ['Эйч энд Эн', 61],
    ]);
    expect(chart.max).toBe(157);
  });

  it('страны — двенадцать, без неустановленной; категории', () => {
    const countries = countriesChart(rows);
    expect(countries).toHaveLength(12);
    expect(countries.slice(0, 3).map((c) => [ru('countries', c.id), c.total])).toEqual([
      ['Россия', 1708],
      ['Казахстан', 627],
      ['Китай', 217],
    ]);
    expect(categoriesChart(rows).slice(0, 3).map((c) => [ru('categories', c.id), c.total])).toEqual([
      ['Кондитерские и хлебобулочные', 628],
      ['Прочие пищевые', 587],
      ['Мясо птицы', 419],
    ]);
  });

  it('сравнение лет: в среднем за месяц и всего, выбор года не учитывается', () => {
    const total = yearComparison(base, 'total');
    expect(total.slice(0, 3).map((d) => [ru('categories', d.id), d.before, d.after])).toEqual([
      ['Кондитерские и хлебобулочные', 443, 185],
      ['Прочие пищевые', 396, 191],
      ['Мясо птицы', 239, 180],
    ]);
    const month = yearComparison(base, 'month')[0];
    expect(month.before).toBeCloseTo(443 / 12, 6);
    expect(month.after).toBeCloseTo(185 / 8, 6);
    expect(month.change).toBeCloseTo((185 / 8 - 443 / 12) / (443 / 12), 6);
  });
});

describe('карта', () => {
  it('страна с наибольшим числом записей и её производители', () => {
    const { map } = select();
    const counts = countryCounts(map);
    expect(counts).toHaveLength(49);
    const focus = countryFocus(map, counts[0][0]);
    expect(ru('countries', focus.id)).toBe('Россия');
    expect([focus.records, focus.producers, focus.dangerous]).toEqual([1708, 482, 123]);
    expect(focus.top.map(([id, n]) => [producerName(id), n])).toEqual([
      ['Южморрыбфлот', 120],
      ['Эйч энд Эн', 60],
      ['Приосколье', 55],
    ]);
  });

  it('ступени заливки', () => {
    expect([0, 1, 2, 3, 9, 10, 49, 50, 199, 200, 5000].map(mapBin)).toEqual([-1, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(MAP_BINS).toHaveLength(5);
  });
});

describe('записи', () => {
  const { rows } = select();
  const protocols = (list: typeof rows) => list.map((r) => r.protocol);

  it('сортировка как в исходном дашборде: при равенстве — порядок реестра', () => {
    expect(protocols(sortRecords(rows, { key: 'producer', dir: 1 }, 'ru', UNKNOWN).slice(0, 3))).toEqual([
      '2260001026788603',
      '2260001028558057',
      '',
    ]);
    expect(protocols(sortRecords(rows, { key: 'country', dir: -1 }, 'ru', UNKNOWN).slice(0, 2))).toEqual([
      '2250001024607776',
      '2250001024607829',
    ]);
    expect(protocols(sortRecords(rows, { key: 'year', dir: -1 }, 'ru', UNKNOWN).slice(0, 2))).toEqual([
      '2260001216692178',
      '2260002186692803',
    ]);
  });

  it('страницы по 25, номер за пределами прижимается к последней', () => {
    const first = paginate(rows, 0);
    expect([first.items.length, first.from, first.to, first.pages]).toEqual([25, 1, 25, 152]);
    const last = paginate(rows, 999);
    expect([last.page, last.from, last.to, last.items.length]).toEqual([151, 3776, 3793, 18]);
    expect(paginate([], 3)).toEqual({ items: [], page: 0, pages: 1, from: 1, to: 0 });
  });
});

describe('поиск производителя товара', () => {
  it('приводит написания к одному виду', () => {
    expect(normalizeName('ОАО "Брестский мясокомбинат"')).toBe('брестскиймясокомбинат');
    expect(normalizeName('Брестский Мясокомбинат')).toBe('брестскиймясокомбинат');
    expect(normalizeName('ТОО «Масло-Дел» (Казахстан)')).toBe('маслодел');
  });

  it('находит производителя по строке производителя и по бренду', () => {
    expect(names(findProducers(null, 'ОАО Брестский мясокомбинат'))).toEqual(['Брестский мясокомбинат']);
    expect(names(findProducers('Санта Бремор', null))).toEqual(['Санта Бремор']);
    expect(names(findProducers('Папа Может', 'ОАО ОМПК'))).toEqual(['ОМПК']);
  });

  it('не совпадает по общим словам и частям названий', () => {
    expect(findProducers('Победа', null)).toEqual([]);
    expect(findProducers('Мираторг', 'Россия')).toEqual([]);
    expect(findProducers(null, 'ООО РОСТАГРОКОМПЛЕКС')).toEqual([]);
    expect(findProducers(null, null)).toEqual([]);
  });
});

describe('производитель по вопросу ассистента', () => {
  const found = (query: string) => names(searchProducers(query).map((s) => s.id));

  it('ищет целыми словами: «Масло-Дел» — не «маслодельный комбинат»', () => {
    expect(found('Масло-Дел')).toEqual(['ТОО «Масло-Дел» (Казахстан)', 'ООО «Маслодел» (Россия)']);
    expect(found('масло дел')).toEqual(found('Масло-Дел'));
    expect(found('Брестский')).toEqual(['Брестский мясокомбинат']);
    // «Юг-Молоко» — слово, «МариМолоко» и «молокозавод» — нет.
    expect(found('молоко').every((name) => /(^|[^а-яё])молоко/i.test(name))).toBe(true);
    expect(found('ма')).toEqual([]);
  });

  it('сводка: записи по годам, опасные, злостный', () => {
    const [top] = topProducers(1);
    expect(producerName(top.id)).toBe('ТОО «Масло-Дел» (Казахстан)');
    expect(top).toMatchObject({ records: 140, byYear: { 2025: 112, 2026: 28 }, dangerous: 76, repeatOffender: true });
    expect(producerSummary(top.id)).toBe(top);
    expect(repeatOffenderCount()).toBe(148);
  });
});
