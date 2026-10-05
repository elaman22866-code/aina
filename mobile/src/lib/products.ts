// Источник карточек продуктов для экранов. Прячет, откуда пришли данные:
// кэш на телефоне, Open Food Facts напрямую или собственный сервер (если он настроен).

import * as Crypto from 'expo-crypto';

import { type Lang, SERVER_ENABLED } from '@/constants';

import { analyzeText } from './analysis';
import * as api from './api';
import { normalizeBarcode } from './barcode';
import { cardFromOff, emptyAnalysis, withFreshAnalysis } from './card';
import { catalogProduct, type CatalogSummary, searchCatalog, searchCatalogTerms } from './catalog';
import { type Category, matchesCategory } from './categories';
import { cacheCard, cachedCard, searchCached } from './db';
import { getLexicon } from './dictionary';
import { fetchOffProduct } from './off';
import type { Analysis, ProductCard, ProductSummary } from './types';

export { normalizeBarcode, withFreshAnalysis };

export type BarcodeLookup =
  | { found: true; card: ProductCard }
  | { found: false; barcode: string; pending: boolean; preview: Analysis | null };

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
    image: c.images.front,
  }));

  const seen = new Set(items.map((i) => i.barcode).filter(Boolean));
  for (const found of await searchCatalog(query, {}, 30)) {
    if (seen.has(found.barcode)) continue;
    items.push(catalogSummary(found));
  }
  return { items, offline: SERVER_ENABLED };
}

/**
 * Подборка категории «Главной» — прямо из вшитого каталога, без сети. Кандидаты ищутся по корням,
 * затем остаются товары нужного типа (`matchesCategory`: «Колбаса молочная» — не молочное).
 * Оценки пока нет: она считается при открытии карточки, как у товаров каталога в обычном поиске.
 */
export async function searchCategory(category: Category): Promise<ProductSummary[]> {
  const candidates = await searchCatalogTerms(category.terms, {}, 400);
  return candidates
    .filter((found) => matchesCategory(category, found.name))
    .slice(0, 40)
    .map(catalogSummary);
}

// Оценку не показываем, пока не разобран состав: она считается при открытии карточки.
// null, а не 'unknown': серая точка значила бы «данных мало», а их просто ещё не смотрели.
function catalogSummary(found: CatalogSummary): ProductSummary {
  return {
    id: `off:${found.barcode}`,
    barcode: found.barcode,
    name: found.name,
    brand: found.brand,
    score: null,
    overall: null,
    image: found.imageFrontUrl,
  };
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
