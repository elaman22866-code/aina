// Источник карточек продуктов для экранов. Прячет, откуда пришли данные:
// кэш на телефоне, Open Food Facts напрямую или собственный сервер (если он настроен).

import * as Crypto from 'expo-crypto';

import { type Lang, SERVER_ENABLED } from '@/constants';

import { analyzeText, type Lexicon } from './analysis';
import * as api from './api';
import { normalizeBarcode } from './barcode';
import { catalogProduct, type CatalogProduct, searchCatalog } from './catalog';
import { cacheCard, cachedCard, searchCached } from './db';
import { BUNDLED_DICTIONARY, getLexicon } from './dictionary';
import { fetchOffProduct, type OffProduct } from './off';
import type { Allergens, Analysis, CatalogFacts, ProductCard, ProductSummary } from './types';

export { normalizeBarcode };

export type BarcodeLookup =
  | { found: true; card: ProductCard }
  | { found: false; barcode: string; pending: boolean; preview: Analysis | null };

/** Пересчитывает оценку по сохранённому тексту состава текущим словарём и на выбранном языке. */
export function withFreshAnalysis(card: ProductCard, lexicon: Lexicon, lang: Lang): ProductCard {
  if (card.ingredients_text == null) return card;
  const analysis = analyzeText(card.ingredients_text, lexicon, lang);
  return {
    ...card,
    classification: analysis.classification,
    ingredients: analysis.ingredients,
    allergens: mergeAllergens(analysis.allergens, card.source_allergens),
    dictionary_version: analysis.dictionary_version,
  };
}

/** Карточка из кэша телефона, сразу пересчитанная. Показывается мгновенно, до ответа сети. */
export async function cachedProduct(by: { id?: string; barcode?: string }, lang: Lang): Promise<ProductCard | null> {
  const card = await cachedCard(by);
  return card ? withFreshAnalysis(card, await getLexicon(), lang) : null;
}

/** Своя карточка важнее данных из сети: пользователь сам сфотографировал и проверил состав. */
export const isLocalCard = (card: ProductCard) => card.source === 'local';

/**
 * Поиск по штрихкоду в сети: на сервере, если он настроен, иначе в Open Food Facts.
 * Бросает api.NetworkError, если сеть недоступна.
 */
export async function lookupBarcode(rawBarcode: string, lang: Lang): Promise<BarcodeLookup> {
  const barcode = normalizeBarcode(rawBarcode) ?? rawBarcode;
  if (SERVER_ENABLED) {
    const result = await api.lookupBarcode(barcode, lang);
    if (result.found) {
      await cacheCard(result.card, lang);
      return result;
    }
    return { found: false, barcode, pending: result.pending_submission, preview: result.preview };
  }

  const started = Date.now();
  // Сначала вшитый каталог товаров Казахстана: работает без сети и быстрее, чем запрос в OFF.
  const local = await catalogProduct(barcode);
  if (local) {
    const card = { ...cardFromOff(local, await getLexicon(), lang), lookup_ms: Date.now() - started };
    await cacheCard(card, lang);
    return { found: true, card };
  }
  const off = await fetchOffProduct(barcode);
  if (!off) return { found: false, barcode, pending: false, preview: null };
  const card = { ...cardFromOff(off, await getLexicon(), lang), lookup_ms: Date.now() - started };
  await cacheCard(card, lang);
  return { found: true, card };
}

/** Обновление карточки из сети по id. Для OFF и своих карточек сеть не нужна — null. */
export async function refreshProduct(id: string, lang: Lang): Promise<ProductCard | null> {
  if (!SERVER_ENABLED || id.includes(':')) return null;
  const card = await api.getProduct(id, lang);
  await cacheCard(card, lang);
  return card;
}

export async function searchProducts(query: string, lang: Lang): Promise<{ items: ProductSummary[]; offline: boolean }> {
  if (SERVER_ENABLED) {
    try {
      return { items: await api.searchProducts(query, lang), offline: false };
    } catch (error) {
      if (!(error instanceof api.NetworkError)) throw error;
    }
  }
  // Свои и просмотренные карточки идут первыми: у них уже посчитана оценка.
  const cached = await searchCached(query);
  const items: ProductSummary[] = cached.map((c) => ({
    id: c.id,
    barcode: c.barcode,
    name: c.name,
    brand: c.brand,
    score: c.classification.score,
    overall: c.classification.overall,
  }));

  const seen = new Set(items.map((i) => i.barcode).filter(Boolean));
  for (const found of await searchCatalog(query, {}, 30)) {
    if (seen.has(found.barcode)) continue;
    // Оценку не показываем, пока не разобран состав: она считается при открытии карточки.
    items.push({
      id: `off:${found.barcode}`,
      barcode: found.barcode,
      name: found.name,
      brand: found.brand,
      score: null,
      overall: 'unknown',
    });
  }
  return { items, offline: SERVER_ENABLED };
}

export type LocalProductInput = { text: string; name: string | null; barcode: string | null; lang: Lang };

/** Сохраняет сфотографированный продукт на телефоне. Повторное сохранение того же штрихкода заменяет карточку. */
export async function saveLocalProduct(input: LocalProductInput): Promise<ProductCard> {
  const barcode = input.barcode ? (normalizeBarcode(input.barcode) ?? input.barcode.replace(/\D/g, '')) || null : null;
  const lexicon = await getLexicon();
  const card = withFreshAnalysis(
    {
      id: `local:${barcode ?? Crypto.randomUUID()}`,
      barcode,
      name: input.name,
      brand: null,
      quantity: null,
      source: 'local',
      images: {},
      ingredients_text: input.text,
      ...emptyAnalysis(lexicon),
    },
    lexicon,
    input.lang,
  );
  await cacheCard(card, input.lang);
  return card;
}

export async function analyzeLocally(text: string, lang: Lang): Promise<Analysis> {
  return analyzeText(text, await getLexicon(), lang);
}

function cardFromOff(off: OffProduct | CatalogProduct, lexicon: Lexicon, lang: Lang): ProductCard {
  const byTag = new Map(BUNDLED_DICTIONARY.allergens.filter((a) => a.off_tag).map((a) => [a.off_tag!, a.code]));
  const codes = (tags: string[]) => [...new Set(tags.map((t) => byTag.get(t)).filter((c): c is string => !!c))];
  const sourceAllergens = { contains: codes(off.allergenTags), may_contain: codes(off.traceTags) };
  return withFreshAnalysis(
    {
      id: `off:${off.barcode}`,
      barcode: off.barcode,
      name: off.name[lang] ?? off.name.ru ?? off.name.kk ?? off.name.en ?? null,
      brand: off.brand,
      quantity: off.quantity,
      source: 'off',
      images: off.imageFrontUrl ? { front: off.imageFrontUrl } : {},
      ingredients_text: off.ingredientsText,
      source_allergens: sourceAllergens,
      facts: catalogFacts(off),
      ...emptyAnalysis(lexicon),
      // Без текста состава пересчёта не будет, но аллергены из разметки OFF всё равно показываем.
      allergens: mergeAllergens({ contains: [], may_contain: [] }, sourceAllergens),
    },
    lexicon,
    lang,
  );
}

/**
 * Товар из Open Food Facts по сети знает только состав и картинку,
 * товар из каталога в сборке — ещё и пищевую ценность, Nutri-Score, NOVA и халал.
 */
function catalogFacts(off: OffProduct | CatalogProduct): CatalogFacts | undefined {
  if (!('nutriments' in off)) return undefined;
  return {
    nutriments: off.nutriments,
    nutriscore: off.nutriscore,
    novaGroup: off.novaGroup,
    isHalal: off.isHalal,
    halalCert: off.halalCert,
    onKzShelf: off.onKzShelf,
  };
}

function emptyAnalysis(lexicon: Lexicon) {
  return {
    classification: { score: null, overall: 'unknown' as const, counts: {}, coverage: 0, highlights: [] },
    ingredients: [],
    allergens: { contains: [], may_contain: [] },
    dictionary_version: lexicon.version,
  };
}

/** Как build_card на сервере: объединение без дублей, «может содержать» без того, что уже «содержит». */
function mergeAllergens(fromText: Allergens, fromSource: Allergens | undefined): Allergens {
  const contains = [...new Set([...fromText.contains, ...(fromSource?.contains ?? [])])].sort();
  const mayContain = [...new Set([...fromText.may_contain, ...(fromSource?.may_contain ?? [])])]
    .filter((code) => !contains.includes(code))
    .sort();
  return { contains, may_contain: mayContain };
}
