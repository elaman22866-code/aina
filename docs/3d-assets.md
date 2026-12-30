# Картинки AINA

## Готовые картинки нового дизайна (30.12.2026)

Лежат в `mobile/assets/images/3d/`, сгенерированы без брендов, надписей и людей.

| файл | где | фон |
|---|---|---|
| `category-*.png` (9 штук, 240 × 240) | категории на экране поиска | белый: рисуются на `photoBackdrop` |
| `leaves.png` | ветка в шапке «Главной» | прозрачный |
| `crescent.png` | баннер «Проверка HALAL» | прозрачный |
| `care-shield.png` | баннер AINA Care | прозрачный |

Категории сняты одной сеткой 3 × 3 («реалистичное фото предмета на чистом белом фоне, мягкий свет, без брендов
и надписей») и разрезаны, поэтому свет и масштаб у них общие. Новую категорию снимать тем же описанием.

Остальное ниже — прежний стиль «мягкий клей»: он остался у пустых состояний (SVG-заглушки `illustration.tsx`).

## 3D-иллюстрации пустых состояний

Иллюстрации рисует компонент `mobile/src/components/illustration.tsx`. Пока рендера нет, он показывает
SVG-заглушку в том же стиле. Готовая картинка подключается одной строкой в `RENDERS`:

```ts
const RENDERS: Partial<Record<IllustrationName, ImageSource | number>> = {
  'not-found': require('../../assets/images/3d/not-found.png'),
};
```

Файлы кладутся в `mobile/assets/images/3d/`: `not-found.png`, `not-found@2x.png`, `not-found@3x.png`.
Metro сам выберет плотность под экран.

## Общий стиль (один на все картинки)

Все картинки должны выглядеть как один набор. Поэтому промпт стиля общий, меняется только предмет.

- **Материал:** мягкий матовый «клей» (soft clay, plasticine), без глянца и без металла.
  Края скруглённые, формы чуть «надутые».
- **Свет:** один мягкий источник сверху слева, лёгкий рассеянный свет. Блик слабый, тень мягкая.
- **Камера:** вид чуть сверху (около 20°), ортографическая или почти без перспективы, предмет по центру.
- **Тень:** мягкая контактная тень под предметом, без отражения. Фон **прозрачный**.
- **Цвета — только палитра AINA:**
  - изумрудный `#0E7A58` (тёмный `#07513A`, светлый `#4FB48C`);
  - мятный `#DDF3E8`;
  - бежевый `#F1DCC4`;
  - сливочный `#F3F0E9`;
  - тёплый коричневый `#8A5A3B` (только шоколад, мясо, хлебная корочка);
  - оранжевый `#FF8500` — только там, где нужно «внимание», в наборе сейчас нигде.
- **Нельзя:**
  - красный и жёлтый в любом виде: они заняты светофором оценки;
  - синий и фиолетовый неон, градиентный фон;
  - текст, буквы, цифры, логотипы реальных брендов, люди и лица (кроме мишки в «Детском»).
- **Деталей мало:** 1 главный предмет и 1–2 небольших. Силуэт должен читаться в размере 30 pt.
- **Фирменная деталь:** где уместно, лист AINA — вытянутый изумрудный лист с белой прожилкой,
  как в логотипе.

### Промпт стиля (Midjourney / любой генератор)

```
<ПРЕДМЕТ>, soft matte clay 3D render, plasticine material, rounded inflated shapes,
single soft key light from top-left, subtle ambient occlusion, soft contact shadow,
slight top-down 20° view, centered, isolated on transparent background,
limited palette: emerald green #0E7A58, mint #DDF3E8, warm beige #F1DCC4, cream #F3F0E9,
warm brown #8A5A3B, no red, no yellow, no text, no logos, minimal details,
clean product-illustration style, high detail, 1:1
--style raw --ar 1:1 --no text, letters, red, yellow, background
```

В Spline или Blender: материал — Matte/Clay, roughness около 0,85, без зеркальности. Ключевой свет
слева сверху под 45°, заполняющий свет справа на 30 % яркости, ambient occlusion включён.
Экспорт — PNG с альфа-каналом.

## Размеры

Мастер-рендер каждой картинки — **1024 × 1024 px** с прозрачным фоном, предмет занимает около 80 %
кадра. Из него делаются три файла: базовый, @2x и @3x под размер на экране (таблица ниже).
На экране картинка рисуется через `expo-image`.

| Имя (`IllustrationName`) | Где на экране | Размер на экране, pt | Файлы, px (1x / 2x / 3x) |
|---|---|---|---|
| `welcome` | Экран приветствия, сцена над логотипом | 232 | 232 / 464 / 696 |
| `onboarding` | «Настроим под вас», над заголовком | 132 | 132 / 264 / 396 |
| `empty-history` | Пустая история сканов | 132–168 | 168 / 336 / 504 |
| `empty-favorites` | Пустое избранное | 132–168 | 168 / 336 / 504 |
| `empty-search` | Поиск или категория без результатов | 132 | 168 / 336 / 504 |
| `not-found` | «Продукта пока нет в базе» | 150 | 168 / 336 / 504 |
| `camera` | Нужен доступ к камере | 168 | 168 / 336 / 504 |
| `success` | Свой товар сохранён | 132 | 168 / 336 / 504 |
| `care` | Крупная плитка «Помощь при отравлении» | 68 | 72 / 144 / 216 |
| `halal` | Плитка HALAL | 44 | 48 / 96 / 144 |
| `registry` | Плитка «Реестр нарушений» | 44 | 48 / 96 / 144 |
| `assistant` | Пустой экран ассистента (запас) | 132 | 168 / 336 / 504 |
| `category-dairy` | Чип «Молочное» | 30 | 32 / 64 / 96 |
| `category-sweets` | Чип «Сладости» | 30 | 32 / 64 / 96 |
| `category-drinks` | Чип «Напитки» | 30 | 32 / 64 / 96 |
| `category-snacks` | Чип «Снеки» | 30 | 32 / 64 / 96 |
| `category-bread` | Чип «Хлеб» | 30 | 32 / 64 / 96 |
| `category-meat` | Чип «Мясное» | 30 | 32 / 64 / 96 |
| `category-grains` | Чип «Крупы» | 30 | 32 / 64 / 96 |
| `category-sauces` | Чип «Соусы» | 30 | 32 / 64 / 96 |
| `category-kids` | Чип «Детское» | 30 | 32 / 64 / 96 |

Картинки до 72 pt (плитки разделов, чипы категорий) рендерятся **без контактной тени**, а предмет занимает около 95 % кадра: в чипе 30 pt тень съела бы половину силуэта. Заглушки делают так же.
Маленькие картинки нужно проверить в размере 30 pt. Если силуэт
не читается — упростить предмет, а не уменьшать детали.

## Предметы (что подставить вместо `<ПРЕДМЕТ>`)

| Имя | Предмет |
|---|---|
| `welcome` | a shallow cream ceramic plate with a large emerald leaf (white vein) lying on it, a small beige bread roll and a cream jar beside it |
| `onboarding` | a mint clipboard with three rows: two emerald round checkmarks with short dark-green lines, one empty cream circle |
| `empty-history` | an empty woven beige shopping basket with an emerald handle |
| `empty-favorites` | a soft mint heart-shaped cushion with a small emerald leaf on it |
| `empty-search` | an emerald magnifying glass with a mint glass lens and a warm brown handle, lying at an angle |
| `not-found` | a closed cream-and-beige cardboard box seen from a 3/4 view, with an emerald question mark printed on its side |
| `camera` | a chunky mint retro camera with a big emerald lens ring and a cream lens center |
| `success` | an emerald round seal with a white checkmark, a small mint leaf attached at the top right |
| `care` | a cream first-aid case with a beige handle and an emerald cross |
| `halal` | an emerald round medal with a white checkmark and two mint ribbon tails |
| `registry` | a mint shield with an inner emerald shield and a white checkmark |
| `assistant` | a mint speech bubble with an emerald leaf inside |
| `category-dairy` | a cream milk carton with a mint top and a mint label |
| `category-sweets` | a warm brown chocolate bar half-wrapped in mint foil |
| `category-drinks` | a mint bottle with an emerald cap and a cream label |
| `category-snacks` | two beige square crackers with small dots |
| `category-bread` | a beige bread loaf with three scored lines |
| `category-meat` | a warm brown roasted drumstick with a cream bone end |
| `category-grains` | a beige bowl filled with cream grains |
| `category-sauces` | an emerald jar with a cream lid and a cream label |
| `category-kids` | a beige teddy bear head with a cream muzzle |

## Как проверить набор

1. Сложить все картинки в одну сетку: свет, тень и насыщенность должны совпадать. Если одна картинка
   ярче или темнее остальных — перегенерировать её, а не править цвет вручную.
2. Посмотреть в тёмной теме: контактная тень не должна превращаться в серое пятно на тёмном фоне.
3. Ни на одной картинке нет красного и жёлтого.
