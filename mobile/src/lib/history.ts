// История сканов для экрана: каждый товар один раз и разбивка по дням («Сегодня», «Вчера», дата).
// Чистые функции — экран только подставляет подписи, проверяют тесты.

import type { ScanRecord } from './types';

/**
 * Товар один раз — последним открытием: пять строк одной и той же сгущёнки подряд — шум.
 * Записи сканов в базе не трогаем, меняется только показ. Список уже отсортирован от новых
 * к старым, поэтому первое вхождение — последнее открытие.
 */
export function latestPerProduct(scans: ScanRecord[]): ScanRecord[] {
  const seen = new Set<string>();
  return scans.filter((scan) => {
    const key = scan.barcode ?? scan.product_id ?? scan.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export type DayGroup<T> = {
  /** 0 — сегодня, 1 — вчера и так далее, по местному календарю */
  daysAgo: number;
  /** Любой момент этого дня — для подписи датой */
  date: Date;
  items: T[];
};

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/**
 * Разбивка по календарным дням в порядке списка. Разница в днях считается по полуночам,
 * а не по 24 часам: скан в 23:50 вчера — «вчера», даже если прошло десять минут.
 * Округление спасает дни перехода на летнее время (23 и 25 часов).
 */
export function groupByDay<T>(items: T[], dateOf: (item: T) => Date, now: Date = new Date()): DayGroup<T>[] {
  const today = startOfDay(now);
  const groups: DayGroup<T>[] = [];
  for (const item of items) {
    const date = dateOf(item);
    const daysAgo = Math.round((today - startOfDay(date)) / 86_400_000);
    const last = groups[groups.length - 1];
    if (last && last.daysAgo === daysAgo) last.items.push(item);
    else groups.push({ daysAgo, date, items: [item] });
  }
  return groups;
}
