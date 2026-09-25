# «Состав» — сканер состава продуктов для Казахстана

Некоммерческий учебный проект. Пользователь сканирует штрихкод и видит состав, аллергены, E-добавки
и оценку продукта. Интерфейс на русском, казахском и английском (`mobile/src/i18n`).

## Устройство репозитория

- `mobile/` — приложение на Expo (SDK 57, expo-router, TypeScript). Главное здесь.
- `backend/` — FastAPI + PostgreSQL (uv). Необязателен: приложение работает и без него.
- `supabase/` — схема аккаунта (миграции + RLS) и инструкция по подключению. Тоже необязательна.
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

1. **Офлайн-каталог** `mobile/assets/catalog.db` — SQLite с полнотекстовым поиском (FTS5):
   все 13 018 товаров с составом, добавки, аллергены, пищевая ценность, Nutri-Score, NOVA, халал,
   отметка «на полке РК». 17,6 МБ. Собирается `npm run catalog` (из `mobile/`), рядом пишется
   `catalog-version.json` — по нему приложение решает, перекопировать ли ассет. В git не хранится.
   Читает его `src/lib/catalog.ts`, запросы и разбор строк — в `src/lib/catalog-queries.ts`.
   Старый формат JSON остался как `--format json` и приложением больше не используется.
2. **Порядок поиска товара** (`src/lib/products.ts`): вшитый каталог → свой backend (если задан
   `EXPO_PUBLIC_API_URL`) → Open Food Facts напрямую.
3. **Backend PostgreSQL** заполняется скриптом `backend/scripts/import_kz_catalog.py --only-with-ingredients`.

Metro отдаёт `.db` как ассет (`assetExts` в `metro.config.js`), `expo-sqlite` копирует его на устройство
при первом запуске. Это работает в Expo Go.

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

Посмотреть интерфейс без телефона: `npx expo start --web --port 8082` и открыть `/barcode/<штрихкод>`.
На этой машине Metro **не замечает правки файлов** — после изменений перезапускай с `--clear`,
иначе в браузере будет старая версия. Проверить, что отдаётся свежий код, можно поиском строки
в бандле (`/node_modules/expo-router/entry.bundle?platform=web&dev=true`).

`npx expo export --platform ios` (и `web`) — быстрая проверка, что бандл собирается: ловит битые импорты,
которых не видят `tsc` и jest.

## Договорённости

- Тексты интерфейса — только через `src/i18n` (ru, kk, en), не строками в компонентах.
- Разбор состава, аллергены, E-добавки считаются на телефоне (`src/lib/analysis`); у backend та же логика,
  паритет проверяет `src/lib/analysis/parity.test.ts`.
- Данные Open Food Facts под лицензией ODbL — проект некоммерческий, указание источника сохранять.
- Состав и аллергены — информация, влияющая на здоровье: если товар не найден или привязка сомнительная,
  честно показывать «нет данных», а не угадывать.
- Аккаунт необязателен. Без `EXPO_PUBLIC_SUPABASE_URL` и `EXPO_PUBLIC_SUPABASE_ANON_KEY`
  (`ACCOUNTS_ENABLED === false`) экраны входа не показываются и приложение ведёт себя как раньше —
  всё на устройстве. Любой новый код с аккаунтом обязан работать и в этом режиме.
- В приложении только открытые ключи. `service_role` и ключи нейросети — в секретах Supabase,
  в репозиторий и в `.env` приложения они не попадают.
- Политики RLS: у каждой обязательно и `TO authenticated`, и проверка владельца строки.
  Одной роли мало — иначе любой вошедший читает чужие аллергии.
- «Подходит ли вам» считает `src/lib/fit.ts` (чистая функция, тесты на настоящем словаре).
  «Подходит» говорим только при разобранном составе (`basis: 'full'`): при нераспознанном составе или
  одной разметке аллергенов — «Не можем проверить», но найденный аллерген всё равно «Не подходит».
  Без профиля (`personalized: false`) плашка показывает светофор состава, а не «вам».
- Тема — только из `@/theme` (`src/theme/`: цвета, отступы по сетке 4, шкала шрифтов, радиусы, тени,
  анимации). Текст — через `ThemedText` с `variant`, а не свои `fontSize`.
- У некоторых модулей есть веб-вариант (`db.web.ts`, `secure-storage.web.ts`) — Metro подставляет его
  в браузере, а `tsc` проверяет только основной файл. Добавил функцию в `db.ts` — добавь и в `db.web.ts`;
  `src/lib/platform-parity.ts` сломает `tsc`, если забыть. Новый `*.web.ts` — впиши туда его пару.

## Что известно как незакрытое

- 49 283 сомнительных привязки в `../kz-food-db/output/matches_review.csv` ждут ручной проверки.
- Выгрузка Национального каталога РК (`../kz-food-db/RUN_NKT_EXPORT.cmd`) не настроена — упирается в вход.
- Nutri-Score есть только у 566 товаров, NOVA у 3 505, халал у 133 — плашки показываем по наличию данных.
