"""Иконка AINA во всех размерах — знак-лист с логотипа (components/logo.tsx) на светлом мятном фоне.

Тот же рисунок, что в приложении: тёмно-изумрудный лист, светлый лист внутри и белая прожилка, сетка
100 × 100. Кривые Безье переводятся в многоугольники, заливка — построчно с 4 × 4 подвыборками на пиксель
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


# Фон — мята макета (#DDF3E8) к почти белому, с тёплым бежевым свечением в нижнем углу.
BG_TOP = hex_rgb('#DDF3E8')
BG_BOTTOM = hex_rgb('#F8FAF9')
BG_GLOW = hex_rgb('#F8EFE6')
OUTER_FROM, OUTER_TO = hex_rgb('#08523B'), hex_rgb('#0E7A58')
INNER_FROM, INNER_TO = hex_rgb('#2FA77B'), hex_rgb('#7FD8B4')
WHITE = (1.0, 1.0, 1.0)
SHADOW = hex_rgb('#0B3D2C')

# Знак занимает 64 % стороны иконки — внутри безопасного круга maskable-иконки и скругления iOS.
MARK_SCALE = 0.74
# Передний план адаптивной иконки Android — тот же знак, уменьшенный до безопасной зоны (66 из 108 dp).
FOREGROUND_SCALE = 0.52

# Кривые знака на сетке 100 × 100 — как в logo.tsx.
OUTER = [((16, 84), (6, 46), (38, 10), (88, 12)), ((88, 12), (90, 60), (58, 94), (16, 84))]
INNER = [((24, 76), (16, 50), (38, 22), (74, 18)), ((74, 18), (48, 30), (32, 50), (24, 76))]
VEIN = ((14, 86), (40, 66), (58, 44), (80, 18))
VEIN_WIDTH = 4.5

OUTPUTS = [
    ('assets/images/icon.png', 1024, 'full'),
    ('assets/images/android-icon-background.png', 1024, 'background'),
    ('assets/images/android-icon-foreground.png', 1024, 'foreground'),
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


def stroke_shape(curve, width):
    """Прожилка: толстая у черешка и сходящая на нет к кончику листа — многоугольник по нормалям."""
    line = bezier(*curve)
    left, right = [], []
    last = len(line) - 1
    for i, (x, y) in enumerate(line):
        a = line[max(i - 1, 0)]
        b = line[min(i + 1, last)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy) or 1
        half = width / 2 * (1 - 0.85 * i / last)
        nx, ny = -dy / length * half, dx / length * half
        left.append((x + nx, y + ny))
        right.append((x - nx, y - ny))
    return left + right[::-1]

def coverage(polygon, scale, offset):
    """Доля закрытия каждого пикселя многоугольником (правило чётности), холст BASE × BASE."""
    pts = [(offset + x * scale, offset + y * scale) for x, y in polygon]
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
    """Картинка 1024 × 1024 как список (r, g, b, a)."""
    scale = BASE / 100 * (FOREGROUND_SCALE if layer == 'foreground' else MARK_SCALE)
    offset = (BASE - 100 * scale) / 2
    outer = inner = vein = shadow = None
    if layer != 'background':
        outer = coverage(closed_shape(OUTER), scale, offset)
        inner = coverage(closed_shape(INNER), scale, offset)
        vein = coverage(stroke_shape(VEIN, VEIN_WIDTH), scale, offset)
        # Мягкая тень знака: тот же лист, сдвинутый вниз и размытый перекрытием нескольких сдвигов.
        shadow = [0.0] * (BASE * BASE)
        shifts = [(0, 2.2), (-1.2, 2.8), (1.2, 2.8), (0, 3.6)]
        for sx, sy in shifts:
            moved = coverage([(x + sx, y + sy) for x, y in closed_shape(OUTER)], scale, offset)
            for i, value in enumerate(moved):
                shadow[i] += value / len(shifts)
    pixels = []
    for y in range(BASE):
        for x in range(BASE):
            i = y * BASE + x
            if layer == 'foreground':
                color, alpha = WHITE, 0.0
            else:
                t = clamp((x * 0.3 + y) / (BASE * 1.3))
                color = mix(BG_TOP, BG_BOTTOM, t)
                glow = clamp(1 - math.hypot(x - BASE, y - BASE) / (BASE * 0.8)) * 0.8
                color = mix(color, BG_GLOW, glow * glow)
                alpha = 1.0
            if layer != 'background':
                s = shadow[i] * 0.22
                if s > 0:
                    color = mix(color, SHADOW, s) if alpha else color
                    if not alpha:
                        alpha = s
                        color = SHADOW
                t = clamp((x - y + BASE) / (2 * BASE))
                for cov, col in ((outer[i], mix(OUTER_FROM, OUTER_TO, t)), (inner[i], mix(INNER_FROM, INNER_TO, t)), (vein[i], WHITE)):
                    if cov > 0:
                        cov = min(cov, 1.0)
                        out_alpha = cov + alpha * (1 - cov)
                        color = tuple((c * cov + o * alpha * (1 - cov)) / out_alpha for c, o in zip(col, color))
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
        base_layer = 'full' if layer == 'full' else layer
        if base_layer not in cache:
            cache[base_layer] = render_base(base_layer)
        write_png(MOBILE / relative, size, downsample(cache[base_layer], size), layer == 'foreground')
