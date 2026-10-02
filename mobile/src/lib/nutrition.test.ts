import { HIGH_PER_100G } from './fit';
import { intakeShare, nutrientLevel } from './nutrition';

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
