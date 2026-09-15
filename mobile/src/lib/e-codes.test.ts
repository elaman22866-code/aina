import { findECodes } from './e-codes';

// Те же примеры, что в backend/tests/test_normalize.py: офлайн-разбор должен совпадать с серверным.
describe('findECodes', () => {
  it.each([
    ['E330', ['E330']],
    ['Е330', ['E330']], // кириллическая Е
    ['е-330', ['E330']],
    ['E 471', ['E471']],
    ['E150d', ['E150d']],
    ['Е150с', ['E150c']],
    ['E160a(ii)', ['E160a(ii)']],
    ['Е33О', ['E330']], // OCR: буква О вместо нуля
    ['E1105', ['E1105']],
    ['E322, E476 и Е471', ['E322', 'E476', 'E471']],
    ['E330, E330', ['E330']],
    ['E450iii', ['E450(iii)']],
    ['e160aii', ['E160a(ii)']],
    ['E161h', ['E161h']],
    ['E160A (II)', ['E160a(ii)']],
  ])('%s → %j', (text, expected) => {
    expect(findECodes(text)).toEqual(expected);
  });

  it.each(['E14xx', 'E99', 'E2000', 'витамин E', 'ТЕ330', 'сахар 330 г'])('%s — не Е-код', (text) => {
    expect(findECodes(text)).toEqual([]);
  });
});
