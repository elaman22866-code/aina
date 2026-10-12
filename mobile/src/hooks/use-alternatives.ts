import { useEffect, useState } from 'react';

import { type Alternative, alternativesStem, pickAlternatives, sameTypeProducts, type Scored } from '@/lib/alternatives';
import { cardFromOff } from '@/lib/card';
import { catalogSearchProducts } from '@/lib/catalog';
import { getLexicon } from '@/lib/dictionary';
import type { ProductCard } from '@/lib/types';

import { useProfile } from './use-profile';

/** Сколько соседей ищем по названию и сколько из них разбираем: разбор — около 3 мс на товар. */
const SEARCHED = 300;
const ANALYZED = 60;
const BATCH = 6;

/** Отдать ход интерфейсу между пачками разборов: прокрутка карточки не должна замирать. */
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * «Чем заменить» для открытой карточки (`lib/alternatives.ts`): соседи того же типа из каталога,
 * разобранные тем же словарём. Считается после показа карточки, пачками. `null` — ещё считаем,
 * пустой список — заменять не на что.
 */
export function useAlternatives(card: ProductCard | null): Alternative[] | null {
  const { profile, checks } = useProfile();
  const [result, setResult] = useState<{ key: string; items: Alternative[] } | null>(null);
  const stem = card ? alternativesStem(card) : null;
  const key = card ? `${card.id}|${card.classification.score}|${profile.lang}|${checks.allergens.join()}|${checks.diets.join()}|${checks.avoid.join()}` : '';

  useEffect(() => {
    if (!card) return;
    let alive = true;
    (async () => {
      if (!stem) return [];
      const neighbours = sameTypeProducts(await catalogSearchProducts([[stem]], {}, SEARCHED), card.barcode, stem).slice(0, ANALYZED);
      const lexicon = await getLexicon();
      const scored: Scored[] = [];
      for (let i = 0; i < neighbours.length && alive; i += BATCH) {
        for (const product of neighbours.slice(i, i + BATCH)) scored.push({ card: cardFromOff(product, lexicon, profile.lang), product });
        await yieldToUi();
      }
      return pickAlternatives({ name: card.name, ...card.classification }, scored, checks);
    })()
      .then((items) => {
        if (alive) setResult({ key, items });
      })
      .catch(() => {
        if (alive) setResult({ key, items: [] });
      });
    return () => {
      alive = false;
    };
    // Пересчёт — только при смене товара, его оценки или профиля (всё это входит в key).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return result?.key === key ? result.items : null;
}
