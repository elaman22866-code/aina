import dictionary from '../../../assets/dictionary.json';
import type { DictionaryExport } from '../types';
import cases from './__fixtures__/parity.json';
import { analyzeText, Lexicon } from './index';

// Эталоны считает Python (backend/scripts/export_mobile_dictionary.py) на том же словаре.
// Если тест упал после правки правил на сервере — перенесите правку в порт и перегенерируйте файлы.
const lexicon = Lexicon.fromExport(dictionary as DictionaryExport);

describe('анализ на телефоне совпадает с сервером', () => {
  it.each(cases.map((c) => [JSON.stringify(c.text).slice(0, 60), c.lang, c] as const))('%s [%s]', (_t, _l, c) => {
    expect(analyzeText(c.text, lexicon, c.lang as 'ru' | 'kk' | 'en')).toEqual(c.expected);
  });

  it('словарь загружен целиком', () => {
    expect(lexicon.size).toBe(dictionary.additives.length + dictionary.ingredients.length);
    // Подвида нет в словаре — берётся родительская добавка.
    expect(lexicon.byECode('E330(iv)')?.key).toBe('E330');
  });
});
