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

export type Macro = 'proteins' | 'fat' | 'carbohydrates';

export type EnergyPart = {
  key: Macro;
  grams: number;
  kcal: number;
  /** Доля энергии, 0…1 */
  share: number;
  /** Та же доля в целых процентах; проценты трёх частей в сумме дают ровно 100 */
  percent: number;
};

/** Коэффициенты Атуотера: белки и углеводы — 4 ккал на грамм, жиры — 9 (ЕС 1169/2011, прил. XIV). */
const KCAL_PER_GRAM: Record<Macro, number> = { proteins: 4, fat: 9, carbohydrates: 4 };
const MACROS: Macro[] = ['proteins', 'fat', 'carbohydrates'];

/**
 * Откуда калории: доли энергии белков, жиров и углеводов — пончик на вкладке «Здоровье», как
 * «Nutrition Breakdown» в образце. null — если хотя бы одного из трёх нет или всё по нулям (вода):
 * делить нечего, диаграмму не рисуем. Доли считаются от суммы трёх частей, а не от калорийности
 * с упаковки: там ещё клетчатка, многоатомные спирты и округление, и сумма долей не дала бы 100 %.
 */
export function energySplit(nutriments: Pick<Nutriments, Macro>): EnergyPart[] | null {
  if (MACROS.some((key) => nutriments[key] == null || nutriments[key]! < 0)) return null;
  const kcal = MACROS.map((key) => nutriments[key]! * KCAL_PER_GRAM[key]);
  const total = kcal.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return null;
  const shares = kcal.map((value) => value / total);
  const percents = wholePercents(shares);
  return MACROS.map((key, index) => ({
    key,
    grams: nutriments[key]!,
    kcal: kcal[index],
    share: shares[index],
    percent: percents[index],
  }));
}

/**
 * Целые проценты с суммой ровно 100 (метод наибольшего остатка): простое округление даёт 99 или 101,
 * и подписи под пончиком не сходились бы с целым.
 */
function wholePercents(shares: number[]): number[] {
  const raw = shares.map((share) => share * 100);
  const result = raw.map(Math.floor);
  const order = raw.map((value, index) => ({ index, rest: value - Math.floor(value) })).sort((a, b) => b.rest - a.rest);
  for (let missing = 100 - result.reduce((sum, value) => sum + value, 0), i = 0; missing > 0; missing--, i++) {
    result[order[i % order.length].index] += 1;
  }
  return result;
}
