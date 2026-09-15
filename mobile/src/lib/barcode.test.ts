import { normalizeBarcode } from './barcode';

// Те же случаи, что normalize_barcode на сервере (backend/app/services/products.py).
describe('normalizeBarcode', () => {
  it.each([
    ['4870001234560', '4870001234560'], // EAN-13
    ['96385074', '96385074'], // EAN-8
    ['036000291452', '0036000291452'], // UPC-A → EAN-13
    ['00036000291452', '0036000291452'], // GTIN-14 с ведущим нулём
    [' 4870-0012-34560 ', '4870001234560'], // пробелы и дефисы
  ])('%s → %s', (raw, expected) => {
    expect(normalizeBarcode(raw)).toBe(expected);
  });

  it.each(['4870001234561', '12345', 'сахар', ''])('%s — не штрихкод', (raw) => {
    expect(normalizeBarcode(raw)).toBeNull();
  });
});
