// Пищевая ценность на 100 г: уровень «мало / средне / много» по светофорной шкале FSA
// (как на упаковках в Великобритании) и доля от дневной нормы взрослого по регламенту ЕС 1169/2011.
// Чистые функции — их зовёт вкладка «Здоровье», проверяют тесты.

import { HIGH_PER_100G } from './fit';
import type { Nutriments } from './types';

export type NutrientLevel = 'low' | 'medium' | 'high';

/**
 * «Мало» — не больше этого на 100 г (FSA, твёрдые продукты). «Много» — больше HIGH_PER_100G
 * из fit.ts: тот же порог говорит «много сахара» и ассистент, и плашка «подходит ли вам».
 */
const LOW_PER_100G = { fat: 3, saturatedFat: 1.5, sugars: 5, salt: 0.3 } as const;

type Graded = keyof typeof LOW_PER_100G;

/** Дневная норма взрослого (2000 ккал), ЕС 1169/2011, приложение XIII. У клетчатки нормы в регламенте нет. */
export const REFERENCE_INTAKE: Partial<Record<keyof Nutriments, number>> = {
  energyKcal: 2000,
  fat: 70,
  saturatedFat: 20,
  carbohydrates: 260,
  sugars: 90,
  proteins: 50,
  salt: 6,
};

function isGraded(key: keyof Nutriments): key is Graded {
  return key in LOW_PER_100G;
}

/** Уровень FSA; null — для этого вещества шкалы нет (белки, углеводы, клетчатка, калории). */
export function nutrientLevel(key: keyof Nutriments, amount: number | null): NutrientLevel | null {
  if (amount == null || !isGraded(key)) return null;
  if (amount > HIGH_PER_100G[key]) return 'high';
  if (amount <= LOW_PER_100G[key]) return 'low';
  return 'medium';
}

/** Доля дневной нормы (0,25 = 25 %); null — нормы нет. Больше 1 бывает: 100 г соли больше нормы. */
export function intakeShare(key: keyof Nutriments, amount: number | null): number | null {
  const norm = REFERENCE_INTAKE[key];
  if (amount == null || !norm) return null;
  return amount / norm;
}
