import dictionary from '../../../assets/dictionary.json';
import type { DictionaryExport } from '../types';
import { analyzeText, Lexicon } from './index';
import { findECodes, fixLookalikes, normalizeText } from './text';

// В составах из магазинов и с фото часть букв русского слова бывает латинской: «Cахар» с латинской C
// выглядит так же, но словарь его не узнавал — шоколад получал 100 баллов вместо 66.
const lexicon = Lexicon.fromExport(dictionary as DictionaryExport);

describe('латинские буквы внутри русских и казахских слов', () => {
  it.each([
    ['Cахар', 'Сахар'],
    ['peгулятор', 'регулятор'],
    ['mолоко', 'молоко'],
    ['aрентa', 'арента'],
    ['arент', 'агент'],
    ['nшеничная', 'пшеничная'],
    ['CОСТАВ', 'СОСТАВ'],
    ['өсiмдiк', 'өсімдік'],
    ['TEМПЕРАТУРЕ', 'ТЕМПЕРАТУРЕ'],
  ])('%s → %s', (broken, fixed) => {
    expect(fixLookalikes(broken)).toBe(fixed);
    expect(normalizeText(broken)).toBe(normalizeText(fixed));
  });

  it.each([
    'sugar, cocoa', // латинское слово целиком
    'E330, Е471, E160a(ii), E150d',
    'cоcoa', // одна кириллическая «о» в английском слове: русским его это не делает
    'thermоphilus', // есть буквы без кириллического двойника
    'Coca-Cola, Omega-3 и витамин B12', // слова не смешаны
    'сахар, өсімдік майы',
  ])('не трогает «%s»', (text) => {
    expect(fixLookalikes(text)).toBe(text);
  });

  it('Е-коды читаются как раньше', () => {
    for (const text of ['EЗ30', 'Е33О', 'E150d', 'Е160а', 'E450iii', 'cтабилизатор E1422']) {
      expect(findECodes(fixLookalikes(text))).toEqual(findECodes(text));
    }
  });

  it('состав с латинскими буквами оценивается так же, как правильный', () => {
    const right = analyzeText('Состав: Сахар, молоко сухое, масло пальмовое. Может содержать следы арахиса', lexicon, 'ru');
    const wrong = analyzeText('Cостав: Cахар, mолоко сухoе, маcло пaльмовое. Mожет cодержать следы аpахиса', lexicon, 'ru');
    expect(wrong).toEqual(right);
    expect(wrong.classification.overall).toBe('yellow');
    expect(wrong.allergens.contains).toContain('milk');
    expect(wrong.allergens.may_contain).toContain('peanuts');
  });
});
