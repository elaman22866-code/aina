import { timeAgo } from './time-ago';

const now = new Date(2026, 11, 29, 14, 0);

test('минуты и часы сегодняшнего дня', () => {
  expect(timeAgo(new Date(2026, 11, 29, 14, 0), now)).toEqual({ kind: 'now' });
  expect(timeAgo(new Date(2026, 11, 29, 13, 20), now)).toEqual({ kind: 'minutes', n: 40 });
  expect(timeAgo(new Date(2026, 11, 29, 11, 30), now)).toEqual({ kind: 'hours', n: 2 });
});

test('вчера — по календарю, а не по 24 часам', () => {
  const morning = new Date(2026, 11, 29, 8, 0);
  expect(timeAgo(new Date(2026, 11, 28, 23, 0), morning)).toEqual({ kind: 'yesterday' });
  expect(timeAgo(new Date(2026, 11, 27, 23, 0), morning)).toEqual({ kind: 'date' });
});

test('время из будущего — «сейчас»', () => {
  expect(timeAgo(new Date(2026, 11, 29, 15, 0), now)).toEqual({ kind: 'now' });
});
