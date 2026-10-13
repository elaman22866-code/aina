import type { NewsItem } from './news/collect';
import type { RegistryRecord } from './registry';
import {
  brandInTitle,
  newsAlerts,
  parseAlertSettings,
  producerProtocols,
  registryAlerts,
  visibleAlerts,
  type WatchAlert,
  type WatchedProduct,
} from './watch';

const product = (barcode: string, brand: string | null, manufacturer: string | null = null): WatchedProduct => ({
  barcode,
  name: `Товар ${barcode}`,
  brand,
  manufacturer,
});

const news = (title: string, topic: NewsItem['topic'] = 'safety'): NewsItem => ({
  title,
  link: `https://example.kz/${encodeURIComponent(title)}`,
  source: 'Tengrinews',
  publishedAt: 0,
  topic,
});

describe('brandInTitle', () => {
  it('бренд целиком и в другом падеже', () => {
    expect(brandInTitle('Рахат', 'В Алматы изъяли конфеты Рахат с истёкшим сроком')).toBe(true);
    expect(brandInTitle('Рахат', 'Проверка фабрики «Рахата» выявила нарушения')).toBe(true);
    expect(brandInTitle('Food Master', 'Санэпидконтроль проверил молоко Food Master')).toBe(true);
  });
  it('часть другого слова, короткий и общий бренд — не совпадение', () => {
    expect(brandInTitle('Рахат', 'Рахатлукум подорожал')).toBe(false);
    expect(brandInTitle('Моё', 'Моё мнение о ценах на сахар')).toBe(false);
    expect(brandInTitle('Казахстан', 'В Казахстане отравились шаурмой')).toBe(false);
    expect(brandInTitle('Food Master', 'Master-класс по выпечке хлеба')).toBe(false);
  });
});

describe('newsAlerts', () => {
  it('только новости о безопасности и только с брендом из ваших товаров', () => {
    const products = [product('1', 'Рахат'), product('2', 'Bekker'), product('3', null)];
    const alerts = newsAlerts(products, [
      news('Конфеты Рахат отозвали из магазинов'),
      news('Цены на конфеты Рахат выросли', 'prices'),
      news('Сосиски без бренда изъяли'),
    ]);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ kind: 'news', brand: 'Рахат', products: [{ barcode: '1' }] });
  });
});

describe('registryAlerts', () => {
  it('товары одного производителя — одно предупреждение', () => {
    const find = (brand: string | null) => (brand === 'Мясокомбинат' ? [7] : []);
    const alerts = registryAlerts([product('1', 'Мясокомбинат'), product('2', 'Мясокомбинат'), product('3', 'Другой')], find);
    expect(alerts).toEqual([
      { kind: 'registry', key: 'registry:7', producer: 7, products: [product('1', 'Мясокомбинат'), product('2', 'Мясокомбинат')] },
    ]);
  });
});

describe('AINA Alert', () => {
  const official: WatchAlert = { kind: 'registry', key: 'registry:1', producer: 1, products: [] };
  const media: WatchAlert = { kind: 'news', key: 'news:a', news: news('Конфеты Рахат отозвали'), brand: 'Рахат', products: [] };

  it('официальные — первыми; СМИ можно выключить; скрытые не возвращаются', () => {
    expect(visibleAlerts([media, official], { media: true }, new Set())).toEqual([official, media]);
    expect(visibleAlerts([media, official], { media: false }, new Set())).toEqual([official]);
    expect(visibleAlerts([media, official], { media: true }, new Set(['registry:1']))).toEqual([media]);
  });

  it('настройки: по умолчанию СМИ включены, мусор не ломает', () => {
    expect(parseAlertSettings(null)).toEqual({ media: true });
    expect(parseAlertSettings('{"media":false}')).toEqual({ media: false });
    expect(parseAlertSettings('не json')).toEqual({ media: true });
  });

  it('протоколы производителя: свежий год первым, не больше лимита', () => {
    const rec = (index: number, year: number, producer: number, flags = 0): RegistryRecord => ({
      index, year, producer, country: 0, category: 0, region: 0, place: 0, flags, product: `П${index}`, protocol: `№${index}`,
    });
    const records = [rec(0, 2025, 5), rec(1, 2026, 5, 1), rec(2, 2026, 6), rec(3, 2026, 5), rec(4, 2025, 5)];
    const result = producerProtocols(5, records, (r) => r.flags === 1, 3);
    expect(result.total).toBe(4);
    expect(result.latest).toEqual([
      { year: 2026, product: 'П1', protocol: '№1', dangerous: true },
      { year: 2026, product: 'П3', protocol: '№3', dangerous: false },
      { year: 2025, product: 'П0', protocol: '№0', dangerous: false },
    ]);
  });
});