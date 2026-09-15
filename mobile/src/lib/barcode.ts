/** GTIN-8/12/13/14 → каноническая форма с проверкой контрольной цифры. Порт normalize_barcode. */
export function normalizeBarcode(raw: string): string | null {
  let digits = (raw ?? '').replace(/\D/g, '');
  if (digits.length === 12) digits = `0${digits}`; // UPC-A → EAN-13
  else if (digits.length === 14 && digits.startsWith('0')) digits = digits.slice(1);
  if (![8, 13, 14].includes(digits.length)) return null;
  const body = digits.slice(0, -1);
  const total = [...body].reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (total % 10)) % 10 === Number(digits[digits.length - 1]) ? digits : null;
}
