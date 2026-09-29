// Подходит ли товар лично вам: профиль (аллергии, питание, чего избегать) + карточка → вердикт.
//
// Два правила, которые здесь важнее удобства:
//
// 1. Нечего проверять — так и говорим. Если у товара нет ни состава, ни разметки аллергенов,
//    вердикт `unknown`, а не «подходит». Зелёная плашка на товаре без состава — это обещание,
//    которого приложение не может сдержать.
// 2. Сомнение трактуем в пользу предупреждения. Безлактозное молоко существует, но отличить его
//    по составу нельзя: человеку с непереносимостью полезнее лишнее предупреждение,
//    чем пропущенное.
//
// Модуль чистый — без сети, хранилища и React. Правила проверяются в fit.test.ts.

import type { AllergenCode, AvoidCode, DietCode, Risk } from '@/constants';

import type { Ingredient, ProductCard } from './types';

export type FitVerdict = 'avoid' | 'caution' | 'ok' | 'unknown';
export type FitSeverity = 'avoid' | 'caution' | 'info';

/** Откуда взялось правило — от этого зависит формулировка на экране. */
export type FitSource = 'allergen' | 'trace' | 'diet' | 'avoid' | 'nutrient' | 'composition';

export type FitReason = {
  source: FitSource;
  /** Код из профиля: 'milk', 'vegan', 'palm_oil'… Для `composition` — цвет светофора. */
  code: string;
  severity: FitSeverity;
  /** Что именно нашли: ключ ингредиента, число или количество добавок. */
  detail?: string;
};

/**
 * На чём основан вердикт:
 * - `none` — нет ни состава, ни разметки аллергенов;
 * - `partial` — состав есть, но словарь узнал меньше половины (порог классификатора),
 *   поэтому «подходит» сказать нельзя: неузнанная строка может оказаться чем угодно;
 * - `full` — состав разобран.
 */
export type FitBasis = 'none' | 'partial' | 'full';

export type Fit = {
  verdict: FitVerdict;
  reasons: FitReason[];
  /** Оценка состава товара 0…100 — оценка товара, а не процент совпадения с профилем. */
  score: number | null;
  /** Светофор самого состава: без профиля плашка показывает его, а не личный вердикт. */
  composition: Risk;
  basis: FitBasis;
  /** В профиле есть хоть что-то: аллергии, питание или «чего избегать». Без этого «вам» не говорим. */
  personalized: boolean;
};

export type FitProfile = {
  allergens: AllergenCode[];
  diets: DietCode[];
  avoid: AvoidCode[];
};

type FitCard = Pick<ProductCard, 'classification' | 'ingredients' | 'allergens'> & Partial<ProductCard>;

// Ключи ингредиентов — из словаря (assets/dictionary.json), не выдуманные.
const MEAT = ['pork', 'beef', 'horse-meat', 'chicken', 'mechanically-separated-meat'];
const DAIRY = ['milk', 'milk-powder', 'whey', 'lactose', 'cream', 'cheese', 'casein', 'butter'];
const LACTOSE_BEARING = ['milk', 'milk-powder', 'whey', 'lactose', 'cream'];
const GLUTEN_GRAINS = ['wheat-flour', 'rye-flour', 'wheat-gluten', 'barley-malt'];
const SUGARS = ['sugar', 'glucose-fructose-syrup', 'glucose-syrup', 'dextrose', 'fructose', 'invert-sugar-syrup'];
const PALM = ['palm-oil', 'palm-kernel-oil'];

/**
 * Родственные ингредиенты: «без сахара» — это и без глюкозного сиропа, «без пальмового масла» —
 * и без пальмоядрового. Ключ → вся его группа; ассистент расширяет исключения по этой таблице.
 */
export const INGREDIENT_GROUPS: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  [SUGARS, PALM].flatMap((group) => group.map((key) => [key, group])),
);
const SEA = ['fish', 'crustaceans', 'molluscs'];

/**
 * Пороги «много» на 100 г — светофорная маркировка британского FSA,
 * та же шкала, по которой считают «high» на упаковках. Не наша выдумка.
 */
export const HIGH_PER_100G = { sugars: 22.5, salt: 1.5, saturatedFat: 5, fat: 17.5 } as const;

/**
 * Разбор состава на две части: ключи узнанных ингредиентов и найденные добавки с их риском.
 * Обход рекурсивный — составные ингредиенты («шоколад: сахар, какао») держат части внутри себя.
 */
export function readIngredients(items: Ingredient[]): { keys: Set<string>; additives: { key: string; risk: Risk }[] } {
  const keys = new Set<string>();
  const additives: { key: string; risk: Risk }[] = [];
  const walk = (list: Ingredient[]) => {
    for (const item of list) {
      if (item.match?.kind === 'ingredient') keys.add(item.match.key);
      if (item.match?.kind === 'additive') additives.push({ key: item.match.key, risk: item.risk ?? 'unknown' });
      if (item.children.length) walk(item.children);
    }
  };
  walk(items);
  return { keys, additives };
}

export function fitFor(profile: FitProfile, card: FitCard): Fit {
  const { keys, additives } = readIngredients(card.ingredients);
  const contains = new Set(card.allergens.contains);
  const traces = new Set(card.allergens.may_contain);
  const basis = basisOf(card);

  const reasons: FitReason[] = [];
  const found = (list: string[]) => list.find((key) => keys.has(key));

  // ---- аллергии: всегда первыми и всегда строго ----
  for (const code of profile.allergens) {
    if (contains.has(code)) reasons.push({ source: 'allergen', code, severity: 'avoid' });
    else if (traces.has(code)) reasons.push({ source: 'trace', code, severity: 'caution' });
  }

  // ---- питание ----
  for (const diet of profile.diets) {
    const add = (severity: FitSeverity, detail?: string) => reasons.push({ source: 'diet', code: diet, severity, detail });

    if (diet === 'halal') {
      // Отсутствие сертификата не делает товар харамом, поэтому молчим, пока не нашли причину.
      if (keys.has('pork')) add('avoid', 'pork');
      else if (keys.has('gelatin') && !card.facts?.isHalal) add('caution', 'gelatin');
      else if (card.facts?.isHalal) add('info', card.facts.halalCert ?? undefined);
    }

    if (diet === 'vegetarian' || diet === 'vegan') {
      const meat = found([...MEAT, 'fish', 'gelatin']);
      if (meat) add('avoid', meat);
      else if (SEA.some((code) => contains.has(code))) add('avoid', SEA.find((code) => contains.has(code)));
    }

    if (diet === 'vegan') {
      const animal = found([...DAIRY, 'egg', 'honey']);
      if (animal) add('avoid', animal);
      else if (contains.has('milk') || contains.has('eggs') || contains.has('lactose')) add('avoid', 'milk');
    }

    if (diet === 'gluten_free') {
      const grain = found(GLUTEN_GRAINS);
      if (contains.has('gluten')) add('avoid', 'gluten');
      else if (grain) add('avoid', grain);
      else if (traces.has('gluten')) add('caution', 'gluten');
      // Овёс сам по себе без глютена, но почти всегда едет с пшеницей на одной линии.
      else if (keys.has('oat-flakes')) add('caution', 'oat-flakes');
    }

    if (diet === 'lactose_free') {
      const dairy = found(LACTOSE_BEARING);
      if (contains.has('lactose') || contains.has('milk')) add('avoid', 'lactose');
      else if (dairy) add('avoid', dairy);
      else if (traces.has('milk') || traces.has('lactose')) add('caution', 'lactose');
    }
  }

  // ---- чего избегать ----
  const nutriments = card.facts?.nutriments ?? null;
  for (const code of profile.avoid) {
    if (code === 'palm_oil') {
      const palm = found(PALM);
      if (palm) reasons.push({ source: 'avoid', code, severity: 'caution', detail: palm });
    }

    if (code === 'sugar') {
      // Цифра точнее списка, поэтому если она есть — говорим цифрой.
      if (nutriments?.sugars != null && nutriments.sugars > HIGH_PER_100G.sugars) {
        reasons.push({ source: 'nutrient', code, severity: 'caution', detail: String(nutriments.sugars) });
      } else {
        const sugar = found(SUGARS);
        if (sugar) reasons.push({ source: 'avoid', code, severity: 'caution', detail: sugar });
      }
    }

    if (code === 'salt') {
      if (nutriments?.salt != null && nutriments.salt > HIGH_PER_100G.salt) {
        reasons.push({ source: 'nutrient', code, severity: 'caution', detail: String(nutriments.salt) });
      } else if (keys.has('nitrite-curing-salt')) {
        reasons.push({ source: 'avoid', code, severity: 'caution', detail: 'nitrite-curing-salt' });
      }
    }

    if (code === 'additives' && additives.length) {
      const red = additives.some((a) => a.risk === 'red');
      reasons.push({ source: 'avoid', code, severity: red ? 'avoid' : 'caution', detail: String(additives.length) });
    }
  }

  // ---- собственная оценка состава ----
  // Красный состав не даёт сказать «подходит вам», даже если лично к вам претензий нет.
  if (card.classification.overall === 'red' && !reasons.some((r) => r.severity === 'avoid')) {
    reasons.push({ source: 'composition', code: 'red', severity: 'caution' });
  }

  return {
    verdict: verdictOf(basis, reasons),
    reasons: sortReasons(reasons),
    score: card.classification.score,
    composition: card.classification.overall,
    basis,
    personalized: profile.allergens.length + profile.diets.length + profile.avoid.length > 0,
  };
}

export function basisOf(card: FitCard): FitBasis {
  const tagged = card.allergens.contains.length > 0 || card.allergens.may_contain.length > 0;
  // Одна разметка аллергенов без состава — частичные данные: отсутствие метки не доказывает
  // отсутствие аллергена, поэтому найденное покажем, а «подходит» не скажем.
  if (!card.ingredients.length) return tagged ? 'partial' : 'none';
  // overall === 'unknown' при непустом составе — классификатор узнал меньше половины (MIN_COVERAGE).
  return card.classification.overall === 'unknown' ? 'partial' : 'full';
}

/**
 * Найденное — достоверно при любом покрытии: аллерген в составе остаётся аллергеном,
 * даже если соседние строки не узнаны. А вот «подходит» требует полного разбора.
 */
function verdictOf(basis: FitBasis, reasons: FitReason[]): FitVerdict {
  if (reasons.some((r) => r.severity === 'avoid')) return 'avoid';
  if (reasons.some((r) => r.severity === 'caution')) return 'caution';
  return basis === 'full' ? 'ok' : 'unknown';
}

/** Строгие причины наверх: человек читает первую строку, она должна быть самой важной. */
const ORDER: Record<FitSeverity, number> = { avoid: 0, caution: 1, info: 2 };
const SOURCE_ORDER: Record<FitSource, number> = {
  allergen: 0,
  trace: 1,
  diet: 2,
  avoid: 3,
  nutrient: 4,
  composition: 5,
};

function sortReasons(reasons: FitReason[]): FitReason[] {
  return [...reasons].sort(
    (a, b) => ORDER[a.severity] - ORDER[b.severity] || SOURCE_ORDER[a.source] - SOURCE_ORDER[b.source],
  );
}
