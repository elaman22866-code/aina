import { greetingKey } from './greeting';

test('приветствие меняется по времени суток', () => {
  expect(greetingKey(5)).toBe('greetingMorning');
  expect(greetingKey(11)).toBe('greetingMorning');
  expect(greetingKey(12)).toBe('greetingDay');
  expect(greetingKey(17)).toBe('greetingDay');
  expect(greetingKey(18)).toBe('greetingEvening');
  expect(greetingKey(0)).toBe('greetingEvening');
  expect(greetingKey(4)).toBe('greetingEvening');
});
