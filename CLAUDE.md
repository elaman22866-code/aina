# «Состав» — сканер состава продуктов для Казахстана

Некоммерческий учебный проект. Пользователь сканирует штрихкод и видит состав, аллергены, E-добавки
и оценку продукта. Интерфейс на русском, казахском и английском (`mobile/src/i18n`).

## Устройство репозитория

- `mobile/` — приложение на Expo (SDK 57, expo-router, TypeScript). Главное здесь.
- `backend/` — FastAPI + PostgreSQL (uv). Необязателен: приложение работает и без него.
- `docs/db-schema.html` — схема базы backend.
- `../kz-food-db/` — отдельный конвейер сбора данных (Python), из него берутся все товары.

## Данные: откуда что берётся

Главная база — `../kz-food-db/output/kz_food.sqlite` (≈480 МБ). **Не читай её целиком** — запросы через
`sqlite3` или короткий Python. Основные таблицы:

| таблица | что в ней |
|---|---|
| `products` | 37 430 товаров со штрихкодом; 13 018 с составом; 6 414 с отметкой «на полке РК» (`on_kz_shelf`) |
| `product_additives`, `product_allergens` | E-добавки и аллергены по штрихкоду |
| `retail_products` | 82 тыс. карточек из магазинов (Arbuz, Galmart, ВкусВилл, METRO) — с составом, но часто без штрихкода |
| `retail_matches` | привязка карточек магазинов к штрихкодам: `auto` (≥0.78, влито в `products`) и `review` (на проверку) |
| `barcode_names`, `nkt_products` | справочники штрихкод → название (catalog.app, Национальный каталог РК) |

Главные поля `products`: `barcode, name, name_ru, name_kk, brand, manufacturer, countries, categories,
quantity, ingredients_text, ingredients_ru, ingredients_kk, has_ingredients, allergens, traces, additives,
energy_kcal_100g, proteins_100g, fat_100g, carbohydrates_100g, sugars_100g, salt_100g, nutriscore,
nova_group, is_halal, halal_cert, on_kz_shelf, in_nkt, kz_relevance, image_front_url, source`.
Полная схема: `PRAGMA table_info(products)`. Служебные таблицы `cand_fts*` — поисковый индекс сопоставления.

Как данные попадают в приложение:

1. **Офлайн-каталог** `mobile/assets/catalog.json` (сейчас 8 000 товаров, 6,1 МБ) вшит в сборку.
   Собирается командой `python ../kz-food-db/export_mobile_catalog.py [--limit N] [--with-images]`
   (запускать из `mobile/`). Формат — `OffProduct` из `src/lib/off.ts`. Читает его `src/lib/catalog.ts`.
2. **Порядок поиска товара** (`src/lib/products.ts`): вшитый каталог → свой backend (если задан
   `EXPO_PUBLIC_API_URL`) → Open Food Facts напрямую.
3. **Backend PostgreSQL** заполняется скриптом `backend/scripts/import_kz_catalog.py --only-with-ingredients`.

Если надо больше товаров, чем влезает в JSON, правильный путь — вшитая SQLite-база через `expo-sqlite`
(работает в Expo Go), а не раздувание `catalog.json`.

## Expo Go на iPhone — правила, которые нельзя ломать

- Запуск для Expo Go: `npx expo start` (из `mobile/`). **Не** `npm start` — там `--dev-client` для своей сборки.
- С сентября 2026 Expo Go на iPhone требует входа одним аккаунтом Expo в двух местах:
  `npx expo login` в терминале и тот же аккаунт в самом Expo Go (аватар справа вверху).
- Телефон и компьютер в одной Wi-Fi сети. Если не открывается (брандмауэр Windows, «общественная» сеть) —
  `npx expo start --tunnel` (`@expo/ngrok` уже в devDependencies).
- **Никаких новых сторонних нативных модулей** — в Expo Go есть только модули Expo SDK, иначе приложение
  перестанет открываться. Единственное исключение — `expo-text-extractor` (OCR), он подключается лениво
  в `src/lib/ocr.ts` за проверкой `IS_EXPO_GO` и в Expo Go просто не используется. Так же делай с любым
  нативным модулем, если без него не обойтись.
- С сервером на реальном iPhone: в `mobile/.env` `EXPO_PUBLIC_API_URL=http://<IP компьютера в Wi-Fi>:8000`,
  backend запускать с `--host 0.0.0.0`.

## Команды

```bash
# mobile/
npm install
npx expo start            # Expo Go
npm test                  # jest
npm run typecheck         # tsc --noEmit
npm run lint

# backend/
uv run --group devdb python scripts/dev_postgres.py   # локальная PostgreSQL без Docker
uv run alembic upgrade head
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

После изменений в `mobile/` прогоняй `npm run typecheck` и `npm test`.

## Договорённости

- Тексты интерфейса — только через `src/i18n` (ru, kk, en), не строками в компонентах.
- Разбор состава, аллергены, E-добавки считаются на телефоне (`src/lib/analysis`); у backend та же логика,
  паритет проверяет `src/lib/analysis/parity.test.ts`.
- Данные Open Food Facts под лицензией ODbL — проект некоммерческий, указание источника сохранять.
- Состав и аллергены — информация, влияющая на здоровье: если товар не найден или привязка сомнительная,
  честно показывать «нет данных», а не угадывать.

## Что известно как незакрытое

- В офлайн-каталоге 8 000 из 13 018 товаров с составом — остальные есть только в SQLite.
- 49 283 сомнительных привязки в `../kz-food-db/output/matches_review.csv` ждут ручной проверки.
- Выгрузка Национального каталога РК (`../kz-food-db/RUN_NKT_EXPORT.cmd`) не настроена — упирается в вход.
- Решить, хранить ли `assets/catalog.json` (6,1 МБ) в git или собирать при сборке.
