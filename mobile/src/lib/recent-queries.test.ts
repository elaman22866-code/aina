import { parseRecentQueries, withRecentQuery } from './recent-queries';

jest.mock('./db', () => ({ getMeta: jest.fn(), setMeta: jest.fn() }));

test('новый запрос — первым, повтор не дублируется', () => {
  expect(withRecentQuery(['сыр', 'йогурт'], ' Йогурт ')).toEqual(['Йогурт', 'сыр']);
});

test('не больше шести и не короче двух букв', () => {
  const six = ['а1', 'а2', 'а3', 'а4', 'а5', 'а6'];
  expect(withRecentQuery(six, 'новый')).toEqual(['новый', 'а1', 'а2', 'а3', 'а4', 'а5']);
  expect(withRecentQuery(six, 'ф')).toBe(six);
});

test('битое сохранение — пустой список', () => {
  expect(parseRecentQueries('{')).toEqual([]);
  expect(parseRecentQueries('{"a":1}')).toEqual([]);
  expect(parseRecentQueries('["сыр",5]')).toEqual(['сыр']);
  expect(parseRecentQueries(null)).toEqual([]);
});
