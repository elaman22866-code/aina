"""Иконка «Состава» во всех размерах: зелёный градиент и белая карточка со светофором.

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


# Зелёный «свежего» мира — как шапка реестра (heroFrom / heroTo / heroGlow в src/theme/registry-colors.ts),
# только чуть глубже: на экране «Домой» иконка стоит среди чужих и должна читаться с первого взгляда.
HERO_FROM = hex_rgb('#1D5216')
HERO_TO = hex_rgb('#469A2A')
GLOW = hex_rgb('#A9D96E')
WHITE = (1.0, 1.0, 1.0)
SHADOW = hex_rgb('#0A2A0C')
BAR = hex_rgb('#D5E5CB')
# Светофор приложения — RISK_COLORS в src/theme/colors.ts.
DOTS = [hex_rgb('#1E8E3E'), hex_rgb('#F2A900'), hex_rgb('#D93025')]

CARD = (512, 512, 288, 328, 72)  # центр x, y, полуширина, полувысота, радиус скругления
SHADOW_OFFSET, SHADOW_BLUR = 18, 34
ROWS = [(322, 280), (472, 220), (622, 160)]  # y строки и длина полосы
DOT_X, DOT_R = 352, 46
BAR_X, BAR_H = 442, 46
# Передний план адаптивной иконки Android — та же карточка, уменьшенная до безопасной зоны (66 из 108 dp):
# её не срезает ни круглая маска, ни «капля», ни квадрат со скруглением.
FOREGROUND_SCALE = 0.62

# Файл от mobile/, сторона в пикселях, слой: full — фон с карточкой, background — только фон,
# foreground — только карточка на прозрачном (PNG с альфа-каналом).
# Угол карточки отстоит от центра на 40 % стороны — внутри безопасного круга maskable-иконки (icon-192/512).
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


def over(color, alpha, top, top_alpha):
    """Слой top с непрозрачностью top_alpha поверх (color, alpha); альфа не умножена на цвет."""
    out = top_alpha + alpha * (1 - top_alpha)
    if out <= 0:
        return color, 0.0
    return tuple((t * top_alpha + c * alpha * (1 - top_alpha)) / out for t, c in zip(top, color)), out


def background(x, y):
    # Диагональ сверху слева вниз направо, как у шапок, и лаймовое свечение в правом верхнем углу.
    color = mix(HERO_FROM, HERO_TO, clamp((x + y) / (2 * BASE)))
    glow = clamp(1 - math.hypot(x - BASE, y) / (BASE * 1.2) / 0.55) * 0.75
    return mix(color, GLOW, glow * glow)


def rounded_rect_sdf(px, py, cx, cy, hw, hh, r):
    qx = abs(px - cx) - (hw - r)
    qy = abs(py - cy) - (hh - r)
    return math.hypot(max(qx, 0.0), max(qy, 0.0)) + min(max(qx, qy), 0.0) - r


def draw_card(px, py, color, alpha, coverage):
    """Карточка со светофором поверх (color, alpha); px, py — в единицах карточки."""
    cx, cy, hw, hh, r = CARD
    # Мягкая тень под карточкой: глубина без обводки.
    shadow_distance = rounded_rect_sdf(px, py - SHADOW_OFFSET, cx, cy, hw, hh, r)
    if shadow_distance < SHADOW_BLUR:
        strength = clamp((SHADOW_BLUR - shadow_distance) / (2 * SHADOW_BLUR)) * 0.32
        color, alpha = over(color, alpha, SHADOW, strength)
    card = coverage(rounded_rect_sdf(px, py, cx, cy, hw, hh, r))
    if card > 0:
        color, alpha = over(color, alpha, WHITE, card)
        for (row_y, length), dot in zip(ROWS, DOTS):
            if abs(py - row_y) > 60:
                continue
            color, alpha = over(color, alpha, dot, coverage(math.hypot(px - DOT_X, py - row_y) - DOT_R))
            half = length / 2
            bar = rounded_rect_sdf(px, py, BAR_X + half, row_y, half, BAR_H / 2, BAR_H / 2)
            color, alpha = over(color, alpha, BAR, coverage(bar))
    return color, alpha


def render(size, layer):
    # Расстояния считаем в единицах холста 1024 и переводим в пиксели итогового размера:
    # сглаживание всегда шириной в один настоящий пиксель.
    scale = size / BASE
    card_scale = FOREGROUND_SCALE if layer == 'foreground' else 1.0

    def coverage(distance):
        # distance — в единицах карточки; на холсте карточка меньше в card_scale раз.
        return clamp(0.5 - distance * card_scale * scale)

    raw = bytearray()
    for y in range(size):
        raw.append(0)  # фильтр строки PNG: без фильтра
        py = (y + 0.5) / scale
        for x in range(size):
            px = (x + 0.5) / scale
            if layer == 'foreground':
                color, alpha = (1.0, 1.0, 1.0), 0.0
            else:
                color, alpha = background(px, py), 1.0
            if layer != 'background':
                card_x = BASE / 2 + (px - BASE / 2) / card_scale
                card_y = BASE / 2 + (py - BASE / 2) / card_scale
                color, alpha = draw_card(card_x, card_y, color, alpha, coverage)
            raw.extend(int(round(clamp(c) * 255)) for c in color)
            if layer == 'foreground':
                raw.append(int(round(clamp(alpha) * 255)))
    return bytes(raw)


def write_png(path, size, raw, with_alpha):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xFFFFFFFF)

    color_type = 6 if with_alpha else 2  # RGBA или RGB
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, color_type, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    path.write_bytes(png)
    print(f'{path.relative_to(MOBILE)}  {size}x{size}  {len(png) // 1024} KB')


if __name__ == '__main__':
    for relative, size, layer in OUTPUTS:
        write_png(MOBILE / relative, size, render(size, layer), layer == 'foreground')
