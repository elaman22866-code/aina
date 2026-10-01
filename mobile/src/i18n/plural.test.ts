import { en } from './en';
import { kk } from './kk';
import { pluralIndex } from './plural';
import { ru } from './ru';

describe('формы слова после числа', () => {
  it('русский: запись, записи, записей', () => {
    const forms = ru.registryRecordsCount.split('|');
    const word = (n: number) => forms[pluralIndex('ru', n)].replace('{count}', String(n));
    expect([1, 2, 5, 11, 12, 14, 21, 22, 25, 101, 111, 1708].map(word)).toEqual([
      '1 запись',
      '2 записи',
      '5 записей',
      '11 записей',
      '12 записей',
      '14 записей',
      '21 запись',
      '22 записи',
      '25 записей',
      '101 запись',
      '111 записей',
      '1708 записей',
    ]);
  });

  it('английский — две формы, казахский — одна', () => {
    expect([1, 2].map((n) => pluralIndex('en', n))).toEqual([0, 1]);
    expect([1, 2, 5].map((n) => pluralIndex('kk', n))).toEqual([0, 0, 0]);
  });

  it('у слов с числом нужное количество форм на каждом языке', () => {
    const keys = ['registryCountriesCount', 'registryRecordsCount', 'registryProducersCount'] as const;
    for (const key of keys) {
      expect(ru[key].split('|')).toHaveLength(3);
      expect(en[key].split('|')).toHaveLength(2);
      expect(kk[key].split('|')).toHaveLength(1);
    }
  });
});
