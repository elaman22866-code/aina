import { HIGH_PER_100G } from './fit';
import { energySplit, intakeShare, nutrientLevel } from './nutrition';

describe('откуда калории', () => {
  it('доли энергии по Атуотеру, проценты в сумме ровно 100', () => {
    // Пирожное «Барни»: 6 г белков, 15 г жиров, 58 г углеводов на 100 г.
    const parts = energySplit({ proteins: 6, fat: 15, carbohydrates: 58 })!;
    expect(parts.map((p) => p.key)).toEqual(['proteins', 'fat', 'carbohydrates']);
    expect(parts.map((p) => p.kcal)).toEqual([24, 135, 232]);
    expect(parts.map((p) => p.percent)).toEqual([6, 35, 59]);
    expect(parts.reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(1);
  });

  it('округление не теряет и не добавляет процент', () => {
    for (const [proteins, fat, carbohydrates] of [
      [1, 1, 1],
      [10, 3.3, 0],
      [33.3, 0, 33.3],
      [0.1, 0, 99.9],
    ]) {
      const parts = energySplit({ proteins, fat, carbohydrates })!;
      expect(parts.reduce((sum, p) => sum + p.percent, 0)).toBe(100);
    }
  });

  it('без одного из трёх или при нулевой энергии — диаграммы нет', () => {
    expect(energySplit({ proteins: 3, fat: null, carbohydrates: 5 })).toBeNull();
    expect(energySplit({ proteins: 0, fat: 0, carbohydrates: 0 })).toBeNull();
  });
});

describe('пищевая ценность на 100 г', () => {
  it('уровни FSA: границы «мало» включительно, «много» — строго больше', () => {
    expect(nutrientLevel('sugars', 5)).toBe('low');
    expect(nutrientLevel('sugars', 5.1)).toBe('medium');
    expect(nutrientLevel('sugars', 22.5)).toBe('medium');
    expect(nutrientLevel('sugars', 22.6)).toBe('high');
    expect(nutrientLevel('salt', 0.3)).toBe('low');
    expect(nutrientLevel('salt', 1.6)).toBe('high');
    expect(nutrientLevel('saturatedFat', 1.5)).toBe('low');
    expect(nutrientLevel('fat', 17.5)).toBe('medium');
  });

  it('«много» совпадает с порогом, по которому ассистент и плашка говорят «много»', () => {
    for (const key of ['sugars', 'salt', 'saturatedFat', 'fat'] as const) {
      expect(nutrientLevel(key, HIGH_PER_100G[key])).not.toBe('high');
      expect(nutrientLevel(key, HIGH_PER_100G[key] + 0.01)).toBe('high');
    }
  });

  it('для белков, углеводов и калорий уровня нет, для пустого значения — тоже', () => {
    expect(nutrientLevel('proteins', 30)).toBeNull();
    expect(nutrientLevel('carbohydrates', 80)).toBeNull();
    expect(nutrientLevel('energyKcal', 500)).toBeNull();
    expect(nutrientLevel('sugars', null)).toBeNull();
  });

  it('доля дневной нормы взрослого; у клетчатки нормы нет', () => {
    expect(intakeShare('salt', 1.5)).toBeCloseTo(0.25);
    expect(intakeShare('energyKcal', 250)).toBeCloseTo(0.125);
    expect(intakeShare('proteins', 50)).toBe(1);
    expect(intakeShare('salt', 12)).toBe(2);
    expect(intakeShare('fiber', 5)).toBeNull();
    expect(intakeShare('sugars', null)).toBeNull();
  });
});
