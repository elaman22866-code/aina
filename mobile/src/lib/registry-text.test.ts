import { en } from '@/i18n/en';
import { kk } from '@/i18n/kk';
import { type Messages, ru } from '@/i18n/ru';

import { NO_FILTERS, offenders, REGISTRY, registryRecords, selectRecords } from './registry';
import { exportFileName, filterTag, offendersSheet, recordsSheet, type Translate } from './registry-text';

const translator =
  (messages: Messages): Translate =>
  (key, params) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), messages[key]);
const t = translator(ru);

const records = registryRecords();
const countryId = (name: string) => REGISTRY.countries.ru.indexOf(name);

describe('выгрузка реестра в Excel', () => {
  it('имя файла называет выбранные фильтры, без недопустимых знаков', () => {
    expect(exportFileName('records', NO_FILTERS, 'ru', t)).toBe('реестр_2025-2026.xlsx');
    const masloDel = REGISTRY.producers.findIndex((p) => p.name === 'ТОО «Масло-Дел» (Казахстан)');
    const tag = filterTag({ ...NO_FILTERS, year: 2025, country: countryId('Казахстан'), violation: 'fake', producer: masloDel }, 'ru', t);
    expect(tag).toBe('2025_Казахстан_Фальсификат_ТОО-Масло-Дел-(Казахстан)');
    expect(exportFileName('offenders', { ...NO_FILTERS, year: 2026 }, 'ru', t)).toBe('злостные_нарушители_2026.xlsx');
  });

  it('лист нарушителей — столбцы и строки как в исходном дашборде', () => {
    const { rows, base } = selectRecords(records, NO_FILTERS);
    const sheet = offendersSheet(offenders(rows, base, null, { key: 'total', dir: -1 }, 'ru'), 'ru', t);
    expect(sheet.name).toBe('Злостные нарушители');
    expect(sheet.header).toEqual([
      'Место',
      'Производитель',
      'Страна',
      '2025 (12 мес.)',
      '2026 (8 мес.)',
      'Всего',
      'Маркировка',
      'Физ.-хим.',
      'Микробиология',
      'Безопасность',
      'Фальсификат',
      'Повторно в обоих годах',
      'Основные категории',
    ]);
    expect(sheet.rows).toHaveLength(148);
    expect(sheet.rows[0]).toEqual([
      1,
      'ТОО «Масло-Дел» (Казахстан)',
      'Казахстан',
      112,
      28,
      140,
      10,
      71,
      20,
      30,
      26,
      'да',
      'Молочная продукция, Масложировая',
    ]);
    expect(sheet.widths).toHaveLength(sheet.header.length);
  });

  it('лист записей — все записи, нарушения нулями и единицами по порядку битов', () => {
    const sheet = recordsSheet(records, 'ru', t);
    expect(sheet.header).toEqual([
      'Год',
      'Производитель',
      'Страна',
      'Категория',
      'Продукция',
      'Область отбора',
      'Место отбора',
      'Микробиология',
      'Физ.-хим.',
      'Безопасность',
      'Маркировка',
      'Фальсификат',
      'Протокол №',
    ]);
    expect(sheet.rows).toHaveLength(3793);
    const first = sheet.rows[0];
    expect(first.slice(0, 3)).toEqual([2025, 'Южморрыбфлот', 'Россия']);
    expect(first.slice(7, 12)).toEqual([0, 0, 0, 1, 0]); // только маркировка
    expect(first[12]).toBe('2250001024283561');
    expect(String(first[6])).toContain('Абай');
    const unknown = sheet.rows.find((r) => r[1] === 'Производитель не указан');
    expect(unknown).toBeDefined();
  });

  it('тексты выгрузки есть на всех языках', () => {
    for (const messages of [kk, en]) {
      const sheet = recordsSheet(records.slice(0, 1), 'kk', translator(messages));
      expect(sheet.header.every((h) => h.length > 0)).toBe(true);
    }
    expect(exportFileName('records', NO_FILTERS, 'en', translator(en))).toBe('registry_2025-2026.xlsx');
  });
});
