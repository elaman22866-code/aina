import type { NewsItem } from './news/collect';
import { brandInTitle, newsAlerts, registryAlerts, type WatchedProduct } from './watch';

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
