// «Чем заменить»: товары того же типа из вшитого каталога, у которых состав оценён лучше и которые
// не противоречат профилю. Оценки в каталоге не хранятся — состав соседей разбирается здесь же, тем же
// словарём, что и карточка: оценка замены совпадёт с той, что человек увидит, открыв её.
//
// Тип товара — главное слово названия (`headWords` из categories.ts): «Шоколад молочный Рахат» —
// шоколад, «Молочный шоколад» — тоже шоколад, а не молоко. Сравниваем основы без окончаний:
// «конфеты» и «конфета» — один тип, «сыр» и «сырок» — разные.

// Здесь только правила, без каталога и словаря на телефоне: поиск соседей и разбор их состава —
// в hooks/use-alternatives.ts. Так правила проверяются тестами на настоящем каталоге в Node.

import type { Risk } from '@/constants';

import type { CatalogProduct } from './catalog';
import { fold, headWords } from './categories';
import { fitFor, type FitProfile } from './fit';
import type { ProductCard } from './types';

export type Alternative = {
  id: string;
  barcode: string;
  name: string;
  brand: string | null;
  quantity: string | null;
  image: string | null;
  score: number;
  overall: Risk;
};

/** Приставки перед типом: «Мини-пицца» — пицца, «Био-йогурт» — йогурт. */
const PREFIXES = /^(мини|макси|супер|био|эко|экстра|премиум)[\s-]+/;

/** Тип товара — существительное в голове названия: у «Жевательные конфеты» — «конфеты». */
export function productType(name: string | null): string | null {
  if (!name) return null;
  const head = headWords(fold(name).trim().replace(PREFIXES, ''));
  return head.length ? head[head.length - 1] : null;
}

/** Окончание после `fold`: «й» уже стало «и». */
const ENDING = /[аяоеэыиуюь]{1,2}$/;

/** Основа слова без окончания. Слишком короткую основу не берём: у «чаи» осталось бы «ча». */
export function typeStem(word: string): string {
  const stem = word.replace(ENDING, '');
  return stem.length >= 3 ? stem : word;
}

/** Единицы и служебные слова названий — по ним товары не похожи друг на друга. */
const NOT_KEYS = new Set(['гр', 'мл', 'кг', 'шт', 'для', 'без', 'со', 'вкусом', 'вкус']);

/**
 * Приметы названия: начала значимых слов (по 5 букв — «плавленый» и «плавленые» совпадут), без цифр,
 * единиц и самого типа. По ним из лучших замен выше та, что ближе к товару: к плавленому сыру —
 * плавленый сыр, а не моцарелла.
 */
export function nameKeys(name: string | null, stem: string): Set<string> {
  const keys = new Set<string>();
  for (const word of fold(name ?? '').split(/[^\p{L}]+/u)) {
    if (word.length < 3 || NOT_KEYS.has(word) || word.startsWith(stem)) continue;
    keys.add(word.slice(0, 5));
  }
  return keys;
}

const RISK_RANK: Record<Risk, number> = { green: 0, yellow: 1, red: 2, unknown: 3 };

/** Насколько выше должна быть оценка, чтобы называть товар заменой, а не соседом. */
const MIN_GAIN = 5;
const SHOWN = 5;

export type Scored = { card: ProductCard; product: CatalogProduct };

/**
 * Чистая часть отбора: из уже оценённых кандидатов — лучше текущего товара и по оценке, и по цвету
 * светофора, без ваших аллергенов и запретов питания (`fitFor` → `avoid`). Выше — те, что больше похожи
 * названием (`nameKeys`), затем — с оценкой выше, затем — популярнее в Казахстане (в этом порядке
 * кандидаты приходят из каталога). Одно и то же под разными штрихкодами (фасовки) — один раз.
 */
export function pickAlternatives(
  current: { name: string | null; score: number | null; overall: Risk },
  candidates: Scored[],
  profile: FitProfile,
  limit = SHOWN,
): Alternative[] {
  const base = current.score;
  if (base === null || current.overall === 'unknown') return [];
  const type = productType(current.name);
  const stem = type ? typeStem(type) : '';
  const keys = nameKeys(current.name, stem);
  const likeness = (card: ProductCard) => [...nameKeys(card.name, stem)].filter((key) => keys.has(key)).length;
  const better = candidates.filter(({ card }) => {
    const { score, overall } = card.classification;
    if (score === null || overall === 'unknown') return false;
    if (score < base + MIN_GAIN || RISK_RANK[overall] > RISK_RANK[current.overall]) return false;
    return fitFor(profile, card).verdict !== 'avoid';
  });
  const ranked = better
    .map((entry, order) => ({ ...entry, order, likeness: likeness(entry.card) }))
    .sort(
      (a, b) =>
        b.likeness - a.likeness ||
        (b.card.classification.score ?? 0) - (a.card.classification.score ?? 0) ||
        a.order - b.order,
    );

  const seen = new Set<string>();
  const result: Alternative[] = [];
  for (const { card, product } of ranked) {
    const key = `${(card.name ?? '').toLowerCase()}|${(card.brand ?? '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: card.id,
      barcode: product.barcode,
      name: card.name ?? product.barcode,
      brand: card.brand,
      quantity: card.quantity,
      image: product.imageFrontUrl,
      score: card.classification.score ?? 0,
      overall: card.classification.overall,
    });
    if (result.length >= limit) break;
  }
  return result;
}

const nameOf = (product: CatalogProduct) => product.name.ru ?? product.name.kk ?? product.name.en ?? null;

/** Соседи того же типа: ищем по основе, оставляем тех, чьё главное слово с той же основой. */
export function sameTypeProducts(found: CatalogProduct[], barcode: string | null, stem: string): CatalogProduct[] {
  return found.filter((product) => {
    if (product.barcode === barcode || !product.ingredientsText) return false;
    const other = productType(nameOf(product));
    return other !== null && typeStem(other) === stem;
  });
}

/**
 * Основа типа для поиска соседей; null — сравнивать не с чем: у товара нет оценки, типа или он уже
 * зелёный на все 100.
 */
export function alternativesStem(card: ProductCard): string | null {
  const { score, overall } = card.classification;
  if (score === null || overall === 'unknown' || (overall === 'green' && score >= 100)) return null;
  const type = productType(card.name);
  return type ? typeStem(type) : null;
}
