import { formatDateTime, formatNumber } from './format';

describe('formatDateTime', () => {
  const date = new Date(2026, 8, 25, 20, 58);

  it('по-казахски месяц цифрами — без «M09» на месте названия', () => {
    const text = formatDateTime(date, 'kk');
    expect(text).toMatch(/25/);
    expect(text).toMatch(/09/);
    expect(text).not.toMatch(/M\d/);
  });

  it('по-русски месяц словом', () => {
    expect(formatDateTime(date, 'ru')).toMatch(/сент/);
  });
});

describe('formatNumber', () => {
  it('по-русски и по-казахски дробная часть через запятую', () => {
    expect(formatNumber(42.4, 'ru')).toBe('42,4');
    expect(formatNumber(0.5, 'kk')).toBe('0,5');
  });

  it('по-английски — через точку', () => {
    expect(formatNumber(42.4, 'en')).toBe('42.4');
  });

  it('одна цифра после запятой и без лишних нулей', () => {
    expect(formatNumber(1.1111, 'ru')).toBe('1,1');
    expect(formatNumber(10, 'ru')).toBe('10');
  });
});
