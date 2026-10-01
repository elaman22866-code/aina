// Карта мира для дашборда реестра: контуры стран из jsvectormap 1.5.3 (лицензия MIT, её текст
// лежит в самом файле карты). Проекция Меркатора, координаты в своей системе ширины `width`.
// Файл собран из dist/maps/world.js без изменений путей.

import raw from '../../assets/world-map.json';

export type WorldMap = {
  source: string;
  license: string;
  width: number;
  height: number;
  /** [код ISO 3166-1 (у спорных территорий — «_0»…), название по-английски, путь SVG] */
  countries: [string, string, string][];
};

export const WORLD_MAP = raw as unknown as WorldMap;

// ---------- какая страна под пальцем ----------
// Нажатие ловит вся карта, а страну находим сами: так на телефоне один обработчик вместо
// 176 нажимаемых контуров, а в браузере react-native-svg не вешает на каждый контур
// устаревшие обработчики касаний.

type Shape = { iso: string; rings: Float64Array[]; box: [number, number, number, number] };

/** Контуры пути: в картах jsvectormap только M (абсолютно), l (относительно) и Z. */
export function parseRings(d: string): Float64Array[] {
  const rings: Float64Array[] = [];
  const tokens = d.match(/[MmLlZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g) ?? [];
  let points: number[] = [];
  let command = 'M';
  let x = 0;
  let y = 0;
  const close = () => {
    if (points.length >= 6) rings.push(Float64Array.from(points));
    if (points.length) [x, y] = [points[0], points[1]];
    points = [];
  };
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (/[A-Za-z]/.test(token)) {
      if (token === 'Z' || token === 'z') close();
      else command = token;
      continue;
    }
    const a = Number(token);
    const b = Number(tokens[++i]);
    if (command === 'M' || command === 'm') {
      close();
      [x, y] = command === 'M' ? [a, b] : [x + a, y + b];
      // После M следующие пары — линии (M — абсолютные, m — относительные).
      command = command === 'M' ? 'L' : 'l';
    } else if (command === 'L') [x, y] = [a, b];
    else [x, y] = [x + a, y + b];
    points.push(x, y);
  }
  close();
  return rings;
}

function inRing(ring: Float64Array, px: number, py: number): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [xi, yi, xj, yj] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

let shapes: Shape[] | null = null;

function allShapes(): Shape[] {
  shapes ??= WORLD_MAP.countries.map(([iso, , d]) => {
    const rings = parseRings(d);
    const box: Shape['box'] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const ring of rings)
      for (let i = 0; i < ring.length; i += 2) {
        box[0] = Math.min(box[0], ring[i]);
        box[1] = Math.min(box[1], ring[i + 1]);
        box[2] = Math.max(box[2], ring[i]);
        box[3] = Math.max(box[3], ring[i + 1]);
      }
    return { iso, rings, box };
  });
  return shapes;
}

/**
 * Страна в точке карты (в координатах карты) или null — море. Внутри страны может быть другая
 * (Лесото внутри ЮАР): из нескольких попаданий берём меньшую.
 */
export function countryAt(x: number, y: number): string | null {
  let best: string | null = null;
  let bestArea = Infinity;
  for (const s of allShapes()) {
    const [x0, y0, x1, y1] = s.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    // Чётное число пересечений по всем контурам — точка в дыре или снаружи.
    let inside = false;
    for (const ring of s.rings) if (inRing(ring, x, y)) inside = !inside;
    const area = (x1 - x0) * (y1 - y0);
    if (inside && area < bestArea) {
      best = s.iso;
      bestArea = area;
    }
  }
  return best;
}
