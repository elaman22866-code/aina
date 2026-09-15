import { isLatinIngredientLabel } from './label-language';

describe('isLatinIngredientLabel', () => {
  it('принимает импортную этикетку на латинице', () => {
    expect(
      isLatinIngredientLabel('Ingredients: sugar, cocoa butter, whole milk powder, emulsifier (soy lecithin), vanilla'),
    ).toBe(true);
    expect(isLatinIngredientLabel('Zutaten: Zucker, Kakaobutter, Vollmilchpulver, Emulgator Lecithine')).toBe(true);
  });

  it('отправляет на сервер кириллицу, которую OCR телефона превращает в мусор', () => {
    expect(isLatinIngredientLabel('CocTaB: caxap, MyKa nweHNYHaA, E330')).toBe(false);
    expect(isLatinIngredientLabel('')).toBe(false);
  });

  it('требует ключевое слово состава, а не просто латинский текст', () => {
    expect(isLatinIngredientLabel('Best before end see bottom of the pack please')).toBe(false);
  });
});
