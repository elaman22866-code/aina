import {
  hazardCounts,
  localUnit,
  RASFF,
  RASFF_DEFAULT,
  rasffItems,
  rasffLabel,
  rasffUrl,
  riskTone,
  roleCount,
  selectRasff,
  yearCounts,
  yearOf,
} from './rasff';

const items = rasffItems();

describe('данные RASFF', () => {
  it('есть оба списка, номера не повторяются', () => {
    expect(roleCount(items, 'origin')).toBeGreaterThan(0);
    expect(roleCount(items, 'distribution')).toBeGreaterThan(0);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('у продуктов «из Казахстана» Казахстан среди стран происхождения', () => {
    for (const item of items.filter((i) => i.role === 'origin')) expect(item.origins).toContain('KZ');
  });

  it('новые уведомления первыми', () => {
    const dates = items.map((i) => i.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('у каждой подписи есть перевод на все три языка', () => {
    for (const item of items) {
      for (const lang of ['ru', 'kk', 'en'] as const) {
        expect(item.product[lang]).toBeTruthy();
        expect(RASFF.labels.hazards[item.hazard]?.[lang]).toBeTruthy();
        expect(RASFF.labels.categories[item.category]?.[lang]).toBeTruthy();
        expect(RASFF.labels.countries[item.notifier]?.[lang]).toBeTruthy();
        expect(RASFF.labels.risks[item.risk]?.[lang]).toBeTruthy();
        expect(RASFF.labels.classifications[item.cls]?.[lang]).toBeTruthy();
        for (const m of item.measures) expect(RASFF.labels.measures[m]?.[lang]).toBeTruthy();
        for (const f of item.findings) expect(f.s[lang]).toBeTruthy();
      }
    }
  });

  it('у русского и казахского продукта кириллица, а не английский текст RASFF', () => {
    for (const item of items) {
      expect(item.product.ru).toMatch(/[а-яё]/i);
      expect(item.product.kk).toMatch(/[а-яёәғқңөұүһі]/i);
    }
  });
});

describe('отбор', () => {
  it('по умолчанию — все уведомления из Казахстана', () => {
    expect(selectRasff(items, RASFF_DEFAULT)).toHaveLength(roleCount(items, 'origin'));
  });

  it('опасность и год сужают список', () => {
    const [top] = hazardCounts(selectRasff(items, RASFF_DEFAULT));
    const byHazard = selectRasff(items, { ...RASFF_DEFAULT, hazard: top.key });
    expect(byHazard).toHaveLength(top.count);
    const year = yearOf(byHazard[0]);
    const both = selectRasff(items, { ...RASFF_DEFAULT, hazard: top.key, year });
    expect(both.length).toBeGreaterThan(0);
    expect(both.every((i) => i.hazard === top.key && yearOf(i) === year)).toBe(true);
  });

  it('опасности: в сумме все уведомления, частые первыми', () => {
    const list = selectRasff(items, { ...RASFF_DEFAULT, role: 'distribution' });
    const counts = hazardCounts(list);
    expect(counts.reduce((s, c) => s + c.count, 0)).toBe(list.length);
    for (let i = 1; i < counts.length; i++) expect(counts[i - 1].count).toBeGreaterThanOrEqual(counts[i].count);
  });

  it('годы идут подряд, пустой год — ноль', () => {
    const counts = yearCounts(items);
    for (let i = 1; i < counts.length; i++) expect(counts[i].year).toBe(counts[i - 1].year + 1);
    expect(counts.reduce((s, c) => s + c.count, 0)).toBe(items.length);
    expect(yearCounts([])).toEqual([]);
  });
});

describe('подписи и ссылки', () => {
  it('неизвестный ключ показывается как есть', () => {
    expect(rasffLabel('hazards', 'hcn', 'ru')).toBe('Синильная кислота');
    expect(rasffLabel('hazards', 'nope', 'ru')).toBe('nope');
  });

  it('ссылка ведёт на уведомление в RASFF Window', () => {
    expect(rasffUrl({ id: 872284 })).toBe('https://webgate.ec.europa.eu/rasff-window/screen/notification/872284');
  });

  it('единицы по-русски и по-казахски', () => {
    expect(localUnit('mg/kg', 'ru')).toBe('мг/кг');
    expect(localUnit('µg/kg', 'kk')).toBe('мкг/кг');
    expect(localUnit('g/kg', 'ru')).toBe('г/кг');
    expect(localUnit('g/100g', 'ru')).toBe('г/100 г');
    expect(localUnit('mg/kg', 'en')).toBe('mg/kg');
    expect(localUnit('/25g', 'ru')).toBe('/25g');
  });

  it('красным — только серьёзный риск', () => {
    expect(riskTone('serious')).toBe('danger');
    expect(riskTone('potentially_serious')).toBe('attention');
    expect(riskTone('not_serious')).toBe('neutral');
    expect(riskTone('undecided')).toBe('neutral');
  });
});
