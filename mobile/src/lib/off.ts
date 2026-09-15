// Прямые запросы к Open Food Facts (API v2) для автономного режима.
// Порт parse_off_product из backend/app/services/off_client.py. Данные OFF — лицензия ODbL.

import { BARCODE_LOOKUP_TIMEOUT_MS, OFF_BASE_URL, OFF_USER_AGENT } from '@/constants';

import { NetworkError } from './api';

const OFF_FIELDS = [
  'code',
  'lang',
  'product_name',
  'product_name_ru',
  'product_name_kk',
  'product_name_en',
  'brands',
  'quantity',
  'ingredients_text',
  'ingredients_text_ru',
  'ingredients_text_kk',
  'ingredients_text_en',
  'image_front_url',
  'allergens_tags',
  'traces_tags',
].join(',');

// Для рынка Казахстана русский и казахский текст состава предпочтительнее английского.
const TEXT_LANG_PRIORITY = ['ru', 'kk', 'en'] as const;

export type OffProduct = {
  barcode: string;
  name: Partial<Record<'ru' | 'kk' | 'en', string>>;
  brand: string | null;
  quantity: string | null;
  ingredientsText: string | null;
  imageFrontUrl: string | null;
  allergenTags: string[];
  traceTags: string[];
};

type OffRaw = Record<string, unknown>;

const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export function parseOffProduct(data: OffRaw): OffProduct {
  const name: OffProduct['name'] = {};
  for (const lang of ['ru', 'kk', 'en'] as const) {
    const value = str(data[`product_name_${lang}`]);
    if (value) name[lang] = value;
  }
  const mainLang = str(data.lang) || 'und';
  if (!Object.keys(name).length && str(data.product_name)) {
    const lang = (['ru', 'kk', 'en'] as string[]).includes(mainLang) ? (mainLang as 'ru' | 'kk' | 'en') : 'en';
    name[lang] = str(data.product_name);
  }

  let ingredientsText: string | null = null;
  for (const lang of TEXT_LANG_PRIORITY) {
    const value = str(data[`ingredients_text_${lang}`]);
    if (value) {
      ingredientsText = value;
      break;
    }
  }
  ingredientsText ??= str(data.ingredients_text) || null;

  const tags = (value: unknown) => (Array.isArray(value) ? value.filter((t): t is string => typeof t === 'string') : []);
  return {
    barcode: str(data.code),
    name,
    brand: str(data.brands).split(',')[0].trim() || null,
    quantity: str(data.quantity) || null,
    ingredientsText,
    imageFrontUrl: str(data.image_front_url) || null,
    allergenTags: tags(data.allergens_tags),
    traceTags: tags(data.traces_tags),
  };
}

/** null — товара нет в Open Food Facts. NetworkError — нет сети или OFF не ответил. */
export async function fetchOffProduct(barcode: string): Promise<OffProduct | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BARCODE_LOOKUP_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(`${OFF_BASE_URL}/api/v2/product/${encodeURIComponent(barcode)}?fields=${OFF_FIELDS}`, {
      headers: { Accept: 'application/json', 'User-Agent': OFF_USER_AGENT },
      signal: controller.signal,
    });
  } catch (error) {
    throw new NetworkError(String(error));
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 404) return null;
  if (!response.ok) throw new NetworkError(`Open Food Facts: HTTP ${response.status}`);
  const payload = (await response.json()) as { status?: number; product?: OffRaw };
  if (payload.status !== 1 || !payload.product) return null;
  return parseOffProduct({ code: barcode, ...payload.product });
}
