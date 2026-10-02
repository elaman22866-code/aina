import { groupByDay, latestPerProduct } from './history';
import type { ScanRecord } from './types';

const scan = (id: string, barcode: string | null, at: string): ScanRecord =>
  ({ id, barcode, product_id: null, scanned_at: at }) as ScanRecord;

describe('история сканов', () => {
  it('товар один раз — по последнему открытию', () => {
    const list = [
      scan('3', '111', '2026-10-02T10:00:00'),
      scan('2', '222', '2026-10-02T09:00:00'),
      scan('1', '111', '2026-10-01T08:00:00'),
    ];
    expect(latestPerProduct(list).map((s) => s.id)).toEqual(['3', '2']);
  });

  it('по дням: сегодня, вчера по полуночи, а не по 24 часам; порядок списка сохраняется', () => {
    const now = new Date(2026, 9, 2, 0, 10); // 2 октября, 00:10
    const items = [
      { at: new Date(2026, 9, 2, 0, 5) },
      { at: new Date(2026, 9, 1, 23, 50) }, // десять минут назад, но уже вчера
      { at: new Date(2026, 9, 1, 9, 0) },
      { at: new Date(2026, 8, 28, 12, 0) },
    ];
    const groups = groupByDay(items, (item) => item.at, now);
    expect(groups.map((g) => [g.daysAgo, g.items.length])).toEqual([
      [0, 1],
      [1, 2],
      [4, 1],
    ]);
  });

  it('пустая история — пустая разбивка', () => {
    expect(groupByDay([], () => new Date())).toEqual([]);
  });
});
