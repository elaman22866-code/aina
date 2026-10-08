import { chatRows, dayStart } from './chat';
import type { NewsItem } from './collect';

const at = (day: number, hour: number) => new Date(2026, 9, day, hour, 0, 0).getTime();
const item = (title: string, source: string, time: number): NewsItem => ({
  title,
  link: `https://example.kz/${encodeURIComponent(title)}`,
  source,
  publishedAt: time,
  topic: 'market',
});

describe('chatRows', () => {
  const rows = chatRows([
    item('a', 'Tengrinews', at(7, 9)),
    item('b', 'Tengrinews', at(7, 10)),
    item('c', 'Kazinform', at(7, 11)),
    item('d', 'Kazinform', at(8, 8)),
  ]);
  const describeRow = (row: (typeof rows)[number]) =>
    row.kind === 'day' ? `день ${new Date(row.day).getDate()}` : `${row.item.title}${row.showName ? ' имя' : ''}${row.showTail ? ' хвост' : ''}`;

  it('свежие первыми, дата — после последней новости дня (на экране над ними)', () => {
    expect(rows.map(describeRow)).toEqual(['d имя хвост', 'день 8', 'c имя хвост', 'b хвост', 'a имя', 'день 7']);
  });
  it('одна группа — один источник за один день', () => {
    // «c» и «d» от одного издания, но в разные дни — две отдельные группы.
    expect(rows.filter((row) => row.kind === 'message' && row.showName)).toHaveLength(3);
  });
  it('начало суток по времени телефона', () => {
    expect(dayStart(at(7, 23))).toBe(new Date(2026, 9, 7).getTime());
  });
});
