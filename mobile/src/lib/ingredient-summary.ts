// Сводка по разобранному составу для карточки товара: сколько строк какого цвета
// и что в составе вредного или спорного. Чистые функции — их проверяют тесты.

import type { Risk } from '@/constants';

import type { Ingredient } from './types';

/** Все строки дерева состава в том порядке, в каком их показывает список: родитель, затем вложенные. */
export function flattenIngredients(items: Ingredient[]): Ingredient[] {
  return items.flatMap((item) => [item, ...flattenIngredients(item.children)]);
}

/**
 * Сколько строк списка какого цвета. Считаются ровно те строки, у которых в списке есть точка,
 * поэтому легенда над списком всегда сходится с тем, что человек видит ниже.
 */
export function riskCounts(items: Ingredient[]): Record<Risk, number> {
  const counts: Record<Risk, number> = { red: 0, yellow: 0, green: 0, unknown: 0 };
  for (const item of flattenIngredients(items)) {
    if (item.risk) counts[item.risk] += 1;
  }
  return counts;
}

/**
 * Вредное и спорное в составе: сначала красное, затем жёлтое, без повторов — нитрит натрия
 * бывает и отдельной строкой, и внутри нитритной соли. Только узнанное: у него есть объяснение,
 * которое откроется по нажатию.
 *
 * Смесь, внутри которой уже названо вещество того же цвета, не повторяется: из «нитритная соль
 * (соль, нитрит натрия)» достаточно самого нитрита — он и есть причина.
 */
export function flaggedIngredients(items: Ingredient[]): Ingredient[] {
  const all = flattenIngredients(items);
  const seen = new Set<string>();
  const result: Ingredient[] = [];
  for (const risk of ['red', 'yellow'] as const) {
    for (const item of all) {
      if (item.risk !== risk || !item.match) continue;
      if (flattenIngredients(item.children).some((child) => child.match && child.risk === risk)) continue;
      const key = `${item.match.kind}:${item.match.key}`;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

/** Название строки как в списке: у добавки — номер и название, у ингредиента — название из словаря. */
export function ingredientTitle(item: Ingredient): string {
  const title =
    item.match?.kind === 'additive' ? `${item.match.key} · ${item.match.name}` : (item.match?.name ?? item.name);
  return title ? title[0].toLocaleUpperCase() + title.slice(1) : title;
}
