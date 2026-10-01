import { mixColors } from './mix';

describe('смешивание цветов в OKLab', () => {
  it('края — сами цвета', () => {
    expect(mixColors('#08306B', '#BFE9F2', 1)).toBe('#08306B');
    expect(mixColors('#08306B', '#BFE9F2', 0)).toBe('#BFE9F2');
    expect(mixColors('#abc', '#abc', 0.3)).toBe('#AABBCC');
  });

  it('середина чёрного и белого — серый OKLab, а не #808080 как в RGB', () => {
    expect(mixColors('#000000', '#FFFFFF', 0.5)).toBe('#636363');
  });

  it('доля вне 0…1 прижимается к краю', () => {
    expect(mixColors('#FF0000', '#0000FF', 2)).toBe('#FF0000');
  });

  it('не цвет — ошибка, а не тихий чёрный', () => {
    expect(() => mixColors('red', '#000', 0.5)).toThrow();
  });
});
