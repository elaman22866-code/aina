import { inflateRawSync } from 'node:zlib';

import { buildXlsx, columnName, sheetName } from './xlsx';
import { crc32, deflateRaw, utf8, utf8Fallback } from './zip';

/** Читает ZIP через центральный каталог и распаковывает файлы — независимо от нашей записи. */
function unzip(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(view.getUint32(end, true)).toBe(0x06054b50);
  const count = view.getUint16(end + 10, true);
  let p = view.getUint32(end + 16, true);
  const files = new Map<string, string>();
  for (let i = 0; i < count; i++) {
    expect(view.getUint32(p, true)).toBe(0x02014b50);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const packed = view.getUint32(p + 20, true);
    const size = view.getUint32(p + 24, true);
    const nameLength = view.getUint16(p + 28, true);
    const local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
    const dataStart = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(dataStart, dataStart + packed);
    const data = method === 8 ? new Uint8Array(inflateRawSync(raw)) : raw;
    expect(data.length).toBe(size);
    expect(crc32(data)).toBe(crc);
    files.set(name, new TextDecoder().decode(data));
    p += 46 + nameLength;
  }
  return files;
}

describe('zip', () => {
  it('CRC-32 совпадает с контрольным значением', () => {
    expect(crc32(utf8('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('DEFLATE распаковывается zlib без потерь', () => {
    const samples = [
      new Uint8Array(),
      utf8('а'),
      utf8('<row r="1"><c r="A1"/></row>'.repeat(5000)),
      Uint8Array.from({ length: 70_000 }, (_, i) => (i * 7919) % 251),
      Uint8Array.from({ length: 40_000 }, (_, i) => (i % 300 < 3 ? 0 : 97)),
    ];
    for (const data of samples) expect(new Uint8Array(inflateRawSync(deflateRaw(data)))).toEqual(data);
  });

  it('сжимает повторяющийся XML в разы', () => {
    const xml = utf8('<c r="B2" t="s"><v>17</v></c>'.repeat(10_000));
    expect(deflateRaw(xml).length).toBeLessThan(xml.length / 10);
  });

  it('запасной UTF-8 совпадает с TextEncoder, включая эмодзи и одиночный суррогат', () => {
    for (const text of ['Сүт өнімдері', 'Ёлка 🍎', 'a\uD800b', '']) {
      expect(utf8Fallback(text)).toEqual(new TextEncoder().encode(text));
    }
  });
});

describe('xlsx', () => {
  it('буквы столбцов', () => {
    expect([0, 12, 25, 26, 27, 701, 702].map(columnName)).toEqual(['A', 'M', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });

  it('имя листа без запрещённых знаков и не длиннее 31', () => {
    expect(sheetName('Записи: 2025/2026 [все]')).toBe('Записи  2025 2026  все');
    expect(sheetName('x'.repeat(40))).toHaveLength(31);
    expect(sheetName("'''")).toBe('Sheet1');
  });

  it('собирает книгу: заголовок, строки, общие строки, ширина и автофильтр', () => {
    const bytes = buildXlsx({
      name: 'Записи',
      header: ['Год', 'Производитель', 'Протокол №'],
      rows: [
        [2025, 'ТОО «Масло-Дел» <Казахстан> & Co', '2250001024283561'],
        [2026, 'ТОО «Масло-Дел» <Казахстан> & Co', ''],
        [2026, null, 'a\u0001b'],
      ],
      widths: [6, 34, 18],
    });
    const files = unzip(bytes);
    expect([...files.keys()].sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/_rels/workbook.xml.rels',
      'xl/sharedStrings.xml',
      'xl/styles.xml',
      'xl/workbook.xml',
      'xl/worksheets/sheet1.xml',
    ]);

    const sheet = files.get('xl/worksheets/sheet1.xml')!;
    expect(sheet).toContain('<dimension ref="A1:C4"/>');
    expect(sheet).toContain('<autoFilter ref="A1:C4"/>');
    expect(sheet).toContain('<col min="2" max="2" width="34.7" customWidth="1"/>');
    expect(sheet).toContain('<c r="A2"><v>2025</v></c>');
    expect(sheet).toContain('<c r="A1" s="1" t="s"><v>0</v></c>'); // заголовок жирный
    expect(sheet).not.toContain('r="C3"'); // пустая строка — без ячейки
    expect(sheet).not.toContain('r="B4"'); // null — без ячейки

    const strings = files.get('xl/sharedStrings.xml')!;
    // Повторяющееся название производителя хранится один раз, спецсимволы экранированы.
    expect(strings.match(/Масло-Дел/g)).toHaveLength(1);
    expect(strings).toContain('ТОО «Масло-Дел» &lt;Казахстан&gt; &amp; Co');
    // Номер протокола остаётся строкой: 16 цифр числом Excel округлит.
    expect(strings).toContain('<t xml:space="preserve">2250001024283561</t>');
    expect(strings).toContain('<t xml:space="preserve">ab</t>'); // управляющий символ выброшен
    // Ссылок на строки 7 (одна строка встречается дважды), разных — 6.
    expect(strings).toMatch(/count="7" uniqueCount="6"/);

    const workbook = files.get('xl/workbook.xml')!;
    expect(workbook).toContain('<sheet name="Записи" sheetId="1" r:id="rId1"/>');
    expect(workbook).toContain("'Записи'!$A$1:$C$4");
  });
});
