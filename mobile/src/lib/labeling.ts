// Полнота сведений о товаре в нашей базе: есть ли название, производитель, масса, состав, сведения
// об аллергенах, пищевая ценность и фото. Это оценка данных, а не упаковки и не безопасности товара:
// экран так и пишет «в нашей базе». Та же проверка — основа будущей помощи продавцам маркетплейсов
// (интеграции, lib/integrations): какие поля карточки товара не заполнены.

import type { ProductCard } from './types';

export const LABEL_KEYS = ['name', 'manufacturer', 'quantity', 'ingredients', 'allergens', 'nutrition', 'photo'] as const;
export type LabelKey = (typeof LABEL_KEYS)[number];

export type LabelCompleteness = { items: { key: LabelKey; present: boolean }[]; present: number; total: number };

/** Сведения об аллергенах есть, если они размечены или состав разобран почти целиком (от 80 %). */
const ALLERGEN_COVERAGE = 0.8;

export function labelCompleteness(card: ProductCard): LabelCompleteness {
  const n = card.facts?.nutriments;
  const hasIngredients = !!card.ingredients_text?.trim();
  const present: Record<LabelKey, boolean> = {
    name: !!card.name?.trim(),
    manufacturer: !!(card.facts?.manufacturer?.trim() || card.brand?.trim()),
    quantity: !!card.quantity?.trim(),
    ingredients: hasIngredients,
    allergens:
      card.allergens.contains.length + card.allergens.may_contain.length > 0 ||
      (hasIngredients && card.classification.coverage >= ALLERGEN_COVERAGE),
    nutrition: !!n && [n.energyKcal, n.proteins, n.fat, n.carbohydrates].every((value) => value != null),
    photo: !!card.images.front,
  };
  const items = LABEL_KEYS.map((key) => ({ key, present: present[key] }));
  return { items, present: items.filter((item) => item.present).length, total: items.length };
}
