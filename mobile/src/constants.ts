// Адрес backend. Для эмулятора Android localhost хоста — 10.0.2.2, для телефона — IP компьютера в Wi-Fi.
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:8000').replace(/\/$/, '');

export const LANGS = ['ru', 'kk', 'en'] as const;
export type Lang = (typeof LANGS)[number];

export type Risk = 'green' | 'yellow' | 'red' | 'unknown';

// Коды совпадают с таблицей allergens на сервере.
export const ALLERGEN_CODES = [
  'gluten',
  'milk',
  'lactose',
  'eggs',
  'peanuts',
  'tree_nuts',
  'soy',
  'sesame',
  'fish',
  'crustaceans',
  'molluscs',
  'celery',
  'mustard',
  'lupin',
  'sulphites',
] as const;
export type AllergenCode = (typeof ALLERGEN_CODES)[number];

// Непереносимость лактозы должна срабатывать и на молочные продукты, где лактоза не указана отдельно.
export const ALLERGEN_IMPLIES: Partial<Record<AllergenCode, AllergenCode[]>> = {
  lactose: ['milk'],
};

export const BARCODE_LOOKUP_TIMEOUT_MS = 8000;
export const OCR_IMAGE_MAX_SIDE = 1600;
