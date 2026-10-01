// Сборка карточки товара из данных Open Food Facts или каталога: разбор состава,
// аллергены, факты каталога. Чистые функции без базы и сети — ими пользуются
// и экраны (через products.ts), и инструменты ассистента, и тесты.

import type { Lang } from '@/constants';

import bundled from '../../assets/dictionary.json';
import { analyzeText, type Lexicon } from './analysis';
import type { CatalogProduct } from './catalog';
import type { OffProduct } from './off';
import type { Allergens, CatalogFacts, DictionaryExport, ProductCard } from './types';

// Тег OFF → код аллергена приложения («en:milk» → «milk»). Список аллергенов в словаре не меняется
// при его обновлении с сервера, поэтому берём вшитый.
const ALLERGEN_BY_TAG = new Map(
  (bundled as DictionaryExport).allergens.filter((a) => a.off_tag).map((a) => [a.off_tag!, a.code]),
);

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

export function cardFromOff(off: OffProduct | CatalogProduct, lexicon: Lexicon, lang: Lang): ProductCard {
  const codes = (tags: string[]) => [
    ...new Set(tags.map((t) => ALLERGEN_BY_TAG.get(t)).filter((c): c is string => !!c)),
  ];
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
    manufacturer: off.manufacturer,
  };
}

export function emptyAnalysis(lexicon: Lexicon) {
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
