// Адрес собственного backend. Не задан — приложение работает автономно: анализ на телефоне,
// товары из Open Food Facts напрямую, свои продукты хранятся только на устройстве.
// С сервером добавляются общая база с модерацией, обновление словаря и распознавание кириллицы.
export const API_URL: string | null = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/$/, '') || null;
export const SERVER_ENABLED = API_URL !== null;

export const OFF_BASE_URL = 'https://world.openfoodfacts.org';
// OFF просит указывать приложение в User-Agent, чтобы отличать клиентов от ботов.
export const OFF_USER_AGENT = 'Sostav/0.1 (mobile app; Kazakhstan)';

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

// Supabase: аккаунт, синхронизация и ассистент. Без ключей приложение работает как прежде —
// всё на телефоне, экран входа не показывается. Anon-ключ публичный по замыслу, его защищает RLS.
export const SUPABASE_URL: string | null = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, '') || null;
export const SUPABASE_ANON_KEY: string | null = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;
export const ACCOUNTS_ENABLED = SUPABASE_URL !== null && SUPABASE_ANON_KEY !== null;

// Диеты и ограничения профиля: по ним товар помечается «подходит вам» или «не подходит».
export const DIET_CODES = ['halal', 'vegetarian', 'vegan', 'gluten_free', 'lactose_free'] as const;
export type DietCode = (typeof DIET_CODES)[number];

export const AVOID_CODES = ['palm_oil', 'sugar', 'additives', 'salt'] as const;
export type AvoidCode = (typeof AVOID_CODES)[number];

/** Длина кода подтверждения из письма. Ссылки в Expo Go ненадёжны, поэтому только код. */
export const OTP_LENGTH = 6;
