/**
 * Смесь двух цветов, как CSS `color-mix(in oklab, a weight, b)`: `weight` — доля цвета `a` (0…1).
 * Смешиваем в OKLab, а не в RGB: переход между цветами ровный по яркости, без грязной середины
 * (так считает шкала карты и оттенки фона в дашборде реестра). Цвета — `#rgb` или `#rrggbb`.
 */
export function mixColors(a: string, b: string, weight: number): string {
  const w = Math.min(1, Math.max(0, weight));
  const x = toOklab(parseHex(a));
  const y = toOklab(parseHex(b));
  return toHex(fromOklab([0, 1, 2].map((i) => x[i] * w + y[i] * (1 - w)) as Vec));
}

type Vec = [number, number, number];

function parseHex(hex: string): Vec {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error(`Не цвет: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as Vec;
}

function toHex(rgb: Vec): string {
  return `#${rgb
    .map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0'))
    .join('')}`.toUpperCase();
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

// Матрицы OKLab — из описания пространства (Björn Ottosson, 2020).
function toOklab(rgb: Vec): Vec {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, A, B]: Vec): Vec {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(fromLinear) as Vec;
}
