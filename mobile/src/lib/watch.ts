// «Проверьте свои товары»: товары из истории и избранного, чей производитель есть в реестре нарушений
// или чей бренд назван в новости о безопасности. Совпадение — по названию производителя или бренда,
// а не по самому товару: экран так и говорит, как и плашка в карточке (RegistryNotice).
//
// Модуль чистый: товары, реестр и новости передаются снаружи (hooks/use-watch.ts), правила
// проверяются в watch.test.ts.

import type { NewsItem } from './news/collect';
import type { RegistryRecord } from './registry';
import { newsWords } from './news/filter';

export type WatchedProduct = {
  barcode: string;
  name: string | null;
  brand: string | null;
  manufacturer: string | null;
};

export type WatchAlert =
  | { kind: 'registry'; key: string; producer: number; products: WatchedProduct[] }
  | { kind: 'news'; key: string; news: NewsItem; brand: string; products: WatchedProduct[] };

/**
 * Производитель товара в реестре: группируем по производителю — три товара одного комбината
 * дают одно предупреждение, а не три. `find` — `findProducers` из registry.ts.
 */
export function registryAlerts(
  products: WatchedProduct[],
  find: (brand: string | null, manufacturer: string | null) => number[],
): WatchAlert[] {
  const byProducer = new Map<number, WatchedProduct[]>();
  for (const product of products) {
    for (const producer of find(product.brand, product.manufacturer)) {
      byProducer.set(producer, [...(byProducer.get(producer) ?? []), product]);
    }
  }
  return [...byProducer].map(([producer, list]) => ({ kind: 'registry', key: `registry:${producer}`, producer, products: list }));
}

/** Слова-бренды, которые в заголовке ничего не значат: «Казахстан», «Продукты», «Food». */
const WEAK_BRAND_WORDS = new Set([
  'казахстан', 'казахстанскии', 'продукт', 'продукты', 'food', 'foods', 'group', 'компания', 'молоко', 'хлеб',
  'мясо', 'вода', 'premium', 'classic', 'natural', 'фермер', 'домашнии',
]);

/**
 * Назван ли бренд в заголовке: все слова бренда подряд, с окончаниями падежа («Рахат» — «Рахата»).
 * Короче четырёх букв и из одних общих слов — не сравниваем: «Моё» и «Продукты» совпали бы с чем угодно.
 */
export function brandInTitle(brand: string, title: string): boolean {
  const want = newsWords(brand);
  if (!want.length || want.join('').length < 4 || want.every((word) => WEAK_BRAND_WORDS.has(word))) return false;
  const words = newsWords(title);
  const same = (word: string, part: string) => word.startsWith(part) && word.length - part.length <= 2;
  for (let i = 0; i + want.length <= words.length; i++) {
    if (want.every((part, j) => same(words[i + j], part))) return true;
  }
  return false;
}

/** Новости о безопасности, где назван бренд товара из истории или избранного. */
export function newsAlerts(products: WatchedProduct[], news: NewsItem[]): WatchAlert[] {
  const alerts: WatchAlert[] = [];
  for (const item of news) {
    if (item.topic !== 'safety') continue;
    const matched = products.filter((product) => product.brand && brandInTitle(product.brand, item.title));
    if (!matched.length) continue;
    alerts.push({ kind: 'news', key: `news:${item.link}`, news: item, brand: matched[0].brand!, products: matched });
  }
  return alerts;
}

// ---------- AINA Alert ----------
// Правила из ТЗ: предупреждение — только по официальному источнику (протокол испытаний, опубликованный КСЭК);
// новость СМИ показывается отдельно и подписана как неофициальная, её можно выключить; сообщения людей
// предупреждений не порождают вовсе — их в этом модуле нет.

/** Откуда предупреждение: протокол КСЭК в реестре или публикация СМИ. */
export type AlertSource = 'official' | 'media';

export const alertSource = (alert: WatchAlert): AlertSource => (alert.kind === 'registry' ? 'official' : 'media');

export type AlertSettings = {
  /** Показывать ли совпадения бренда в новостях СМИ. Официальные — всегда. */
  media: boolean;
};

export const DEFAULT_ALERT_SETTINGS: AlertSettings = { media: true };

export function parseAlertSettings(raw: string | null): AlertSettings {
  try {
    const value = JSON.parse(raw ?? '{}') as Partial<AlertSettings>;
    return { media: typeof value.media === 'boolean' ? value.media : DEFAULT_ALERT_SETTINGS.media };
  } catch {
    return DEFAULT_ALERT_SETTINGS;
  }
}

/** Официальные — первыми: они важнее и проверены. Порядок внутри группы сохраняется. */
export function visibleAlerts(alerts: WatchAlert[], settings: AlertSettings, dismissed: ReadonlySet<string>): WatchAlert[] {
  const shown = alerts.filter((alert) => !dismissed.has(alert.key) && (settings.media || alertSource(alert) === 'official'));
  return [...shown.filter((a) => alertSource(a) === 'official'), ...shown.filter((a) => alertSource(a) === 'media')];
}

export type ProducerProtocol = Pick<RegistryRecord, 'year' | 'product' | 'protocol'> & { dangerous: boolean };

/**
 * Последние протоколы производителя: сначала свежий год, в году — как в реестре. Номера партии в
 * выгрузке КСЭК нет, поэтому экран просит сверить партию и дату изготовления по упаковке.
 */
export function producerProtocols(
  producer: number,
  records: RegistryRecord[],
  isDangerous: (record: RegistryRecord) => boolean,
  limit = 3,
): { total: number; latest: ProducerProtocol[] } {
  const own = records.filter((record) => record.producer === producer);
  const sorted = [...own].sort((a, b) => b.year - a.year || a.index - b.index);
  return {
    total: own.length,
    latest: sorted.slice(0, limit).map((r) => ({ year: r.year, product: r.product, protocol: r.protocol, dangerous: isDangerous(r) })),
  };
}