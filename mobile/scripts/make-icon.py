"""Иконка AINA во всех размерах — знак с логотипа (components/logo.tsx), щит с листом, на светлой мяте.

Тот же рисунок, что в приложении, сетка 100 × 112. Кривые Безье переводятся в многоугольники, заливка — построчно с 4 × 4 подвыборками на пиксель
(сглаженные края), большие и малые размеры — уменьшением картинки 1024 × 1024. Чистый Python (zlib + struct),
без Pillow и других библиотек.

Из mobile/:  uv run --no-project python scripts/make-icon.py
"""

import math
import struct
import zlib
from pathlib import Path

MOBILE = Path(__file__).resolve().parent.parent
BASE = 1024
SUB = 4  # подвыборок на пиксель по каждой оси


def hex_rgb(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


# Фон — мята шапки (#DFF4EA) к почти белому.
BG_TOP = hex_rgb('#D3EFE1')
BG_BOTTOM = hex_rgb('#F5FAF8')
STROKE = hex_rgb('#0A6B4B')
OUTER = hex_rgb('#0E7A58')
INNER = hex_rgb('#4DBE93')
WHITE = (1.0, 1.0, 1.0)

# Высота знака от стороны иконки: внутри безопасного круга maskable-иконки и скругления iOS.
MARK_SCALE = 0.68
# Передний план адаптивной иконки Android — тот же знак внутри безопасной зоны (66 из 108 dp).
FOREGROUND_SCALE = 0.5

# Кривые знака на сетке 100 x 112 — как в logo.tsx (прямые записаны кривыми с опорами на отрезке).
SHIELD = [
    ((50, 5), (38, 14), (24, 18), (9, 19)),
    ((9, 19), (9, 30), (9, 42), (9, 53)),
    ((9, 53), (9, 79), (25, 96), (50, 107)),
    ((50, 107), (75, 96), (91, 79), (91, 53)),
    ((91, 53), (91, 42), (91, 30), (91, 19)),
    ((91, 19), (76, 18), (62, 14), (50, 5)),
]
SHIELD_WIDTH = 7
# Лист — на сетке 100 x 100, в знаке сдвинут на (19, 23) и уменьшен до 0,62.
LEAF_OUTER = [((16, 84), (6, 46), (38, 10), (88, 12)), ((88, 12), (90, 60), (58, 94), (16, 84))]
LEAF_INNER = [((24, 76), (16, 50), (38, 22), (74, 18)), ((74, 18), (48, 30), (32, 50), (24, 76))]
VEIN = ((17, 85), (38, 63), (58, 42), (80, 20))
VEINS = [((36, 64), (34, 44)), ((52, 48), (52, 29)), ((40, 63), (60, 64)), ((55, 48), (75, 48))]

OUTPUTS = [
    ('assets/images/icon.png', 1024, 'full'),
    ('assets/images/android-icon-background.png', 1024, 'background'),
    ('assets/images/android-icon-foreground.png', 1024, 'foreground'),
    ('assets/images/android-icon-monochrome.png', 1024, 'mono'),
    ('assets/images/favicon.png', 48, 'full'),
    ('public/apple-touch-icon.png', 180, 'full'),
    ('public/icon-192.png', 192, 'full'),
    ('public/icon-512.png', 512, 'full'),
    ('public/favicon-32.png', 32, 'full'),
]


def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def clamp(x, lo=0.0, hi=1.0):
    return lo if x < lo else hi if x > hi else x


def bezier(p0, p1, p2, p3, steps=64):
    pts = []
    for i in range(steps + 1):
        t = i / steps
        u = 1 - t
        pts.append((
            u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
            u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1],
        ))
    return pts


def closed_shape(curves):
    pts = []
    for curve in curves:
        pts.extend(bezier(*curve)[:-1])
    return pts


def leaf_point(point):
    return 19 + point[0] * 0.62, 23 + point[1] * 0.62


def leaf_shape(curves):
    return [leaf_point(p) for p in closed_shape(curves)]


def offset_shape(points, distance):
    """Замкнутый контур, сдвинутый наружу (> 0) или внутрь (< 0): так получается обводка щита."""
    pts = [p for i, p in enumerate(points) if math.dist(p, points[i - 1]) > 1e-6]
    out = []
    for i, (x, y) in enumerate(pts):
        (ax, ay), (bx, by) = pts[i - 1], pts[(i + 1) % len(pts)]
        l1, l2 = math.hypot(x - ax, y - ay), math.hypot(bx - x, by - y)
        # Щит обходится против часовой стрелки (на экране), наружу — нормаль (-dy, dx).
        n1, n2 = (-(y - ay) / l1, (x - ax) / l1), (-(by - y) / l2, (bx - x) / l2)
        nx, ny = n1[0] + n2[0], n1[1] + n2[1]
        scale = min(2 / (nx * nx + ny * ny), 1.5)
        out.append((x + nx * scale * distance, y + ny * scale * distance))
    return out


def stroke_shape(line, width):
    """Линия с круглыми концами — многоугольник; ширина уже в единицах знака."""
    half = width / 2
    left, right = [], []
    last = len(line) - 1
    for i, (x, y) in enumerate(line):
        a, b = line[max(i - 1, 0)], line[min(i + 1, last)]
        length = math.dist(a, b)
        nx, ny = -(b[1] - a[1]) / length * half, (b[0] - a[0]) / length * half
        left.append((x + nx, y + ny))
        right.append((x - nx, y - ny))

    def cap(center, start):
        angle = math.atan2(start[1] - center[1], start[0] - center[0])
        return [(center[0] + half * math.cos(angle - math.pi * k / 12), center[1] + half * math.sin(angle - math.pi * k / 12)) for k in range(1, 12)]

    return left + cap(line[-1], left[-1]) + right[::-1] + cap(line[0], right[0])


def coverage(polygon, scale, left, top):
    """Доля закрытия каждого пикселя многоугольником (правило чётности), холст BASE × BASE."""
    pts = [(left + x * scale, top + y * scale) for x, y in polygon]
    edges = list(zip(pts, pts[1:] + pts[:1]))
    cov = [0.0] * (BASE * BASE)
    weight = 1 / (SUB * SUB)
    for sy in range(BASE * SUB):
        y = (sy + 0.5) / SUB
        xs = []
        for (x0, y0), (x1, y1) in edges:
            if (y0 <= y < y1) or (y1 <= y < y0):
                xs.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
        if not xs:
            continue
        xs.sort()
        row = int(y) * BASE
        for a, b in zip(xs[0::2], xs[1::2]):
            # Подвыборки по x: центры в (k + 0.5) / SUB.
            k0 = max(0, math.ceil(a * SUB - 0.5))
            k1 = min(BASE * SUB - 1, math.floor(b * SUB - 0.5))
            for k in range(k0, k1 + 1):
                cov[row + k // SUB] += weight
    return cov


def render_base(layer):
    """Картинка 1024 x 1024 как список (цвет, прозрачность)."""
    small = layer in ('foreground', 'mono')
    scale = BASE / 112 * (FOREGROUND_SCALE if small else MARK_SCALE)
    left, top = (BASE - 100 * scale) / 2, (BASE - 112 * scale) / 2
    layers = []
    if layer != 'background':
        shield = closed_shape(SHIELD)
        veins = [stroke_shape([leaf_point(p) for p in bezier(*VEIN)], 6 * 0.62)]
        veins += [stroke_shape([leaf_point(a), leaf_point(b)], 4 * 0.62) for a, b in VEINS]
        shapes = [
            (offset_shape(shield, SHIELD_WIDTH / 2), STROKE),
            (offset_shape(shield, -SHIELD_WIDTH / 2), WHITE),
            (leaf_shape(LEAF_OUTER), OUTER),
            (leaf_shape(LEAF_INNER), INNER),
        ] + [(vein, WHITE) for vein in veins]
        layers = [(coverage(shape, scale, left, top), color) for shape, color in shapes]
    pixels = []
    for y in range(BASE):
        for x in range(BASE):
            i = y * BASE + x
            if layer == 'mono':
                # Одноцветная иконка: рамка щита и лист, прожилки прорезаны.
                values = [min(cov[i], 1.0) for cov, _ in layers]
                vein = max(values[4:])
                pixels.append((WHITE, max(values[0] - values[1], values[2] * (1 - vein))))
                continue
            color, alpha = (WHITE, 0.0) if small else (mix(BG_TOP, BG_BOTTOM, y / BASE), 1.0)
            for cov, tint in layers:
                c = min(cov[i], 1.0)
                if c > 0:
                    out_alpha = c + alpha * (1 - c)
                    color = tuple((n * c + o * alpha * (1 - c)) / out_alpha for n, o in zip(tint, color))
                    alpha = out_alpha
            pixels.append((color, alpha))
    return pixels


def downsample(pixels, size):
    if size == BASE:
        return pixels
    factor = BASE / size
    out = []
    for y in range(size):
        y0, y1 = int(y * factor), max(int((y + 1) * factor), int(y * factor) + 1)
        for x in range(size):
            x0, x1 = int(x * factor), max(int((x + 1) * factor), int(x * factor) + 1)
            r = g = b = a = 0.0
            n = 0
            for yy in range(y0, y1):
                for xx in range(x0, x1):
                    (cr, cg, cb), ca = pixels[yy * BASE + xx]
                    r += cr * ca
                    g += cg * ca
                    b += cb * ca
                    a += ca
                    n += 1
            out.append(((r / a, g / a, b / a) if a else (1.0, 1.0, 1.0), a / n))
    return out


def write_png(path, size, pixels, with_alpha):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            color, alpha = pixels[y * size + x]
            raw.extend(int(round(clamp(c) * 255)) for c in color)
            if with_alpha:
                raw.append(int(round(clamp(alpha) * 255)))

    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)

    color_type = 6 if with_alpha else 2
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, color_type, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    path.write_bytes(png)
    print(f'{path.relative_to(MOBILE)}  {size}x{size}  {len(png) // 1024} KB')


if __name__ == '__main__':
    cache = {}
    for relative, size, layer in OUTPUTS:
        if layer not in cache:
            cache[layer] = render_base(layer)
        write_png(MOBILE / relative, size, downsample(cache[layer], size), layer in ('foreground', 'mono'))
