import { REGISTRY } from './registry';
import { countryAt, parseRings, WORLD_MAP } from './world-map';

/** Точка заведомо внутри контура: середина отрезка между двумя пересечениями горизонтали с ним. */
function pointInside(iso: string): [number, number] {
  const d = WORLD_MAP.countries.find(([code]) => code === iso)![2];
  const ring = parseRings(d).sort((a, b) => b.length - a.length)[0];
  const ys = ring.filter((_, i) => i % 2 === 1);
  const y = (Math.min(...ys) + Math.max(...ys)) / 2 + 0.013;
  const xs: number[] = [];
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > y !== yj > y) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
  }
  xs.sort((a, b) => a - b);
  return [(xs[0] + xs[1]) / 2, y];
}

describe('карта мира', () => {
  it('разбирает пути: относительные отрезки складываются от начала контура', () => {
    const [ring] = parseRings('M10,10l5,0l0,5l-5,0Z');
    expect([...ring]).toEqual([10, 10, 15, 10, 15, 15, 10, 15]);
    expect(parseRings('M0,0l1,0l0,1ZM5,5l1,0l0,1Z')).toHaveLength(2);
  });

  it('у каждой страны реестра есть контур на карте', () => {
    const codes = new Set(WORLD_MAP.countries.map(([code]) => code));
    expect(REGISTRY.iso.filter((code) => code && !codes.has(code))).toEqual([]);
  });

  it('находит страну по точке внутри неё', () => {
    for (const iso of REGISTRY.iso.filter(Boolean)) {
      const [x, y] = pointInside(iso);
      expect([iso, countryAt(x, y)]).toEqual([iso, iso]);
    }
  });

  it('в море стран нет', () => {
    expect(countryAt(400, 300)).toBeNull(); // Атлантика
    expect(countryAt(-5, -5)).toBeNull();
  });

  it('страна внутри другой страны важнее внешней', () => {
    const [x, y] = pointInside('LS');
    expect(countryAt(x, y)).toBe('LS');
  });
});
