"""Иконка «Состава» во всех размерах: градиент шапок и белая карточка со светофором.

Чистый Python (zlib + struct), края сглажены по расстоянию до фигур (SDF) — без Pillow и других библиотек.
Рисунок задан на холсте 1024 × 1024 и масштабируется под любой размер: значок вкладки браузера
в 32 пикселя и иконка приложения — одна и та же картинка.

Из mobile/:  uv run --no-project python scripts/make-icon.py
"""

import math
import struct
import zlib
from pathlib import Path

MOBILE = Path(__file__).resolve().parent.parent
BASE = 1024


def hex_rgb(value):
    value = value.lstrip('#')
    return tuple(int(value[i:i + 2], 16) / 255 for i in (0, 2, 4))


# Оттенки шапок (heroFrom / heroTo / heroGlow в src/theme/registry-colors.ts), только чуть глубже:
# на экране «Домой» иконка стоит среди чужих и должна читаться с первого взгляда.
HERO_FROM = hex_rgb('#005B8A')
HERO_TO = hex_rgb('#0093B8')
GLOW = hex_rgb('#18B58F')
WHITE = (1.0, 1.0, 1.0)
SHADOW = (0.0, 0.1, 0.18)
BAR = hex_rgb('#D3E3EC')
# Светофор приложения — RISK_COLORS в src/theme/colors.ts.
DOTS = [hex_rgb('#1E8E3E'), hex_rgb('#F2A900'), hex_rgb('#D93025')]

CARD = (512, 512, 288, 328, 72)  # центр x, y, полуширина, полувысота, радиус скругления
SHADOW_OFFSET, SHADOW_BLUR = 18, 34
ROWS = [(322, 280), (472, 220), (622, 160)]  # y строки и длина полосы
DOT_X, DOT_R = 352, 46
BAR_X, BAR_H = 442, 46

# Файл от mobile/, сторона в пикселях, рисовать ли карточку.
# Угол карточки отстоит от центра на 40 % стороны — внутри безопасного круга maskable-иконки (icon-192/512).
OUTPUTS = [
    ('assets/images/icon.png', 1024, True),
    # Фон адаптивной иконки Android: карточку со светофором рисует передний план android-icon-foreground.png.
    ('assets/images/android-icon-background.png', 1024, False),
    ('assets/images/favicon.png', 48, True),
    ('public/apple-touch-icon.png', 180, True),
    ('public/icon-192.png', 192, True),
    ('public/icon-512.png', 512, True),
    ('public/favicon-32.png', 32, True),
]


def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def clamp(x, lo=0.0, hi=1.0):
    return lo if x < lo else hi if x > hi else x


def background(x, y):
    # Диагональ сверху слева вниз направо, как у шапок, и бирюзово-зелёное свечение в правом верхнем углу.
    color = mix(HERO_FROM, HERO_TO, clamp((x + y) / (2 * BASE)))
    glow = clamp(1 - math.hypot(x - BASE, y) / (BASE * 1.2) / 0.55) * 0.75
    return mix(color, GLOW, glow * glow)


def rounded_rect_sdf(px, py, cx, cy, hw, hh, r):
    qx = abs(px - cx) - (hw - r)
    qy = abs(py - cy) - (hh - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def render(size, with_card):
    # Расстояния считаем в единицах холста 1024 и переводим в пиксели итогового размера:
    # сглаживание всегда шириной в один настоящий пиксель.
    scale = size / BASE

    def coverage(distance):
        return clamp(0.5 - distance * scale)

    raw = bytearray()
    for y in range(size):
        raw.append(0)  # фильтр строки PNG: без фильтра
        py = (y + 0.5) / scale
        for x in range(size):
            px = (x + 0.5) / scale
            color = background(px, py)
            if with_card:
                cx, cy, hw, hh, r = CARD
                # Мягкая тень под карточкой: глубина без обводки.
                shadow_distance = rounded_rect_sdf(px, py - SHADOW_OFFSET, cx, cy, hw, hh, r)
                if shadow_distance < SHADOW_BLUR:
                    color = mix(color, SHADOW, clamp((SHADOW_BLUR - shadow_distance) / (2 * SHADOW_BLUR)) * 0.32)
                card = coverage(rounded_rect_sdf(px, py, cx, cy, hw, hh, r))
                if card > 0:
                    color = mix(color, WHITE, card)
                    for (row_y, length), dot in zip(ROWS, DOTS):
                        if abs(py - row_y) > 60:
                            continue
                        color = mix(color, dot, coverage(math.hypot(px - DOT_X, py - row_y) - DOT_R))
                        half = length / 2
                        bar = rounded_rect_sdf(px, py, BAR_X + half, row_y, half, BAR_H / 2, BAR_H / 2)
                        color = mix(color, BAR, coverage(bar))
            raw.extend(int(round(clamp(c) * 255)) for c in color)
    return bytes(raw)


def write_png(path, size, raw):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)

    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    path.write_bytes(png)
    print(f'{path.relative_to(MOBILE)}  {size}x{size}  {len(png) // 1024} KB')


if __name__ == '__main__':
    for relative, size, with_card in OUTPUTS:
        write_png(MOBILE / relative, size, render(size, with_card))
