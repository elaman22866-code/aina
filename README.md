# Состав — сканер состава продуктов

Мобильное приложение (iOS и Android) для Казахстана: сканирует штрихкод или фотографирует состав на упаковке и раскрашивает Е-добавки и ингредиенты по светофору (красный, жёлтый, зелёный). Аллергии пользователя подсвечиваются отдельно от общей оценки.

```
sostav/
├── backend/            FastAPI + PostgreSQL: разбор состава, классификация, модерация, веб-админка
│   ├── app/domain/     чистая логика: парсер, сопоставление, оценка, аллергены (покрыта тестами)
│   ├── app/api/        REST API /api/v1
│   ├── app/admin/      веб-админка /admin
│   ├── alembic/        миграции схемы БД
│   ├── data/           база Е-добавок, ингредиенты, аллергены, источники и отчёты на проверку
│   └── scripts/        сборка базы добавок, загрузка словаря, импорт из Open Food Facts
├── mobile/             Expo SDK 57 + React Native 0.86: Expo Router, expo-camera, анализ состава на телефоне
├── docs/db-schema.html ER-диаграмма и описание таблиц
└── docker-compose.yml  PostgreSQL для разработки
```

## Два режима работы

Разбор состава, сопоставление с базой добавок и оценка **всегда выполняются на телефоне**. Это TypeScript-порт серверной логики (`mobile/src/lib/analysis/`), база добавок встроена в приложение. От того, настроен ли сервер, зависит только, откуда берутся товары и кто распознаёт кириллицу.

| | **Автономно** (по умолчанию, `EXPO_PUBLIC_API_URL` не задан) | **С сервером** (`EXPO_PUBLIC_API_URL=https://…`) |
|---|---|---|
| Товар по штрихкоду | Open Food Facts напрямую с телефона | Своя база + Open Food Facts через backend |
| Товара нет в базе | Фото состава → продукт сохраняется **только на телефоне** | Фото состава → очередь модерации → общая база |
| Состав на кириллице | Ключ Google Cloud Vision пользователя (Профиль) или ручная правка текста | Google Cloud Vision на сервере |
| Обновление базы добавок | С новой версией приложения | Скачивается с сервера без выпуска версии |
| Поиск | По сохранённым и просмотренным продуктам | По всей базе на сервере |
| Нужно развернуть | Ничего: достаточно Expo Go на телефоне | backend + PostgreSQL + HTTPS |

## Как устроено распознавание

| Что сканируем | Где работает | Почему |
|---|---|---|
| Штрихкод | На телефоне: expo-camera (`CameraView`) | Мгновенно, без сети и без своей сборки |
| Состав латиницей (импорт) | На телефоне: expo-text-extractor (ML Kit на Android, Apple Vision на iOS), только в своей сборке | Быстро, без сети |
| Состав кириллицей (ru/kk) | Google Cloud Vision: через свой сервер или напрямую с ключом пользователя | **OCR на устройстве не распознаёт кириллицу** |
| Е-коды без сети | На телефоне: OCR устройства + встроенная база добавок | Е-коды пишутся латиницей |

С сервером ключ Cloud Vision хранится только на нём (`POST /api/v1/ocr`). В автономном режиме пользователь сам вводит свой ключ в профиле: он лежит в Keychain / Android Keystore и отправляется только в Google.

---

## 1. Backend

Нужны [uv](https://docs.astral.sh/uv/) (он сам поставит Python 3.12) и PostgreSQL 15+.

### PostgreSQL: выберите один вариант

**A. Docker** (ближе всего к production):

```bash
docker compose up -d
```

**B. Без Docker и без установки** (удобно на Windows): встроенный PostgreSQL из Python-пакета. URL базы скрипт сам запишет в `backend/.env`.

```bash
cd backend
uv run --group devdb python scripts/dev_postgres.py
```

В этой сборке нет расширения `pg_trgm`, поэтому поиск по названию работает по подстроке, без нечёткого совпадения. Для production используйте вариант A или управляемый PostgreSQL.

**C. Свой PostgreSQL:** создайте базу `sostav` и пропишите `SOSTAV_DATABASE_URL` в `backend/.env` (образец — `.env.example`).

### Запуск

```bash
cd backend
uv sync
uv run alembic upgrade head
uv run python scripts/load_dictionary.py --version 2026.09.15 --changelog "Первая загрузка"
uv run python scripts/create_staff.py you@example.com --role admin
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

- API и документация: http://localhost:8000/docs
- Админка модерации: http://localhost:8000/admin
- `--host 0.0.0.0` нужен, чтобы телефон в той же Wi-Fi сети видел сервер.

### Стартовая загрузка продуктов из Open Food Facts

```bash
uv run python scripts/import_off.py --country kazakhstan --max-pages 50
uv run python scripts/import_off.py --country russia --max-pages 20 --with-ingredients-only
```

OFF ограничивает поисковый API, поэтому скрипт делает паузу 7 секунд между страницами.

### Google Cloud Vision (распознавание русских и казахских составов)

1. В Google Cloud Console включите **Cloud Vision API** и создайте API-ключ.
2. Ограничьте ключ: только Cloud Vision API и только IP вашего сервера.
3. Добавьте в `backend/.env`: `SOSTAV_GOOGLE_VISION_API_KEY=...`

Без ключа всё остальное работает, а `POST /api/v1/ocr` отвечает 503.

### База Е-добавок

```bash
uv run python scripts/build_additives.py --refresh   # пересобрать из Open Food Facts и data/sources/*
uv run python scripts/load_dictionary.py             # опубликовать новую версию и пересчитать продукты
```

- **`data/review/additives_needs_review.md`** (и `.csv`) — добавки на ручную проверку перед релизом: все красные и те, где источники расходятся. Решение фиксируется в админке «Спорные добавки». При следующей пересборке оно не затирается.
- **`data/review/translations_kk.csv`** — казахские названия для вычитки носителем.
- **`data/sources/`** — курируемые данные: классификации IARC, запреты ЕС, США и ЕАЭС, ручные названия. Статусы по ТР ТС 029/2012 помечены `verified: false`, пока не сверены с первоисточником.

После любой правки в `data/` пересоберите базу, встроенную в приложение, и эталоны для тестов порта:

```bash
uv run python scripts/export_mobile_dictionary.py
```

Скрипт пишет `mobile/assets/dictionary.json` и `mobile/src/lib/analysis/__fixtures__/parity.json`: результаты Python-анализа для набора составов. Jest-тест `parity.test.ts` сверяет с ними TypeScript-порт, а CI проверяет, что оба файла актуальны. Если меняете правила в `app/domain/`, перенесите правку в `mobile/src/lib/analysis/`, иначе тест упадёт.

### Тесты

```bash
uv run pytest                                          # unit-тесты: парсер, классификатор, аллергены, сборка базы, API
SOSTAV_INTEGRATION=1 uv run pytest tests/integration   # сквозной сценарий на настоящей БД (нужны миграции и словарь)
uv run ruff check . && uv run ruff format --check .
```

Встроенная dev-база не поддерживает `pg_trgm`, поэтому нечёткий поиск по названию проверяется только в CI на `postgres:17` (`.github/workflows/ci.yml`).

### Production

```bash
docker build -t sostav-backend backend/
docker run --env-file backend/.env sostav-backend uv run --no-sync alembic upgrade head
docker run -d -p 8000:8000 --env-file backend/.env -v sostav-media:/app/media sostav-backend
```

- Перед backend поставьте reverse proxy с HTTPS (nginx, Caddy). Образ запускает uvicorn с `--proxy-headers`, чтобы лимиты считались по реальному IP клиента.
- В `.env` обязательно задайте свои `SOSTAV_SECRET_KEY` и `SOSTAV_DATABASE_URL`.
- **Лимиты** (`app/services/rate_limit.py`): 20 распознаваний за 10 минут на устройство, 10 регистраций устройств в час с одного IP, 10 неудачных входов в админку за 15 минут. Счётчики хранятся в памяти процесса, поэтому при нескольких экземплярах их нужно перенести в Redis.

---

## 2. Мобильное приложение

### Быстрый старт: Expo Go (iPhone и Android, без сборки и без сервера)

Нужен только Node.js 20+ и телефон в той же сети, что компьютер.

```bash
cd mobile
npm install
npx expo start
```

- **iPhone:** установите **Expo Go** из App Store, откройте штатную «Камеру» и наведите её на QR-код в терминале.
  С сентября 2026 Expo Go на iPhone пускает только при входе одним аккаунтом Expo в двух местах: `npx expo login` в терминале и тот же аккаунт в Expo Go (аватар справа вверху на вкладке Home).
- **Android:** установите **Expo Go** из Google Play, откройте его и нажмите «Scan QR code».
- Если Expo Go не открывает проект (телефон в другой сети или Windows считает Wi-Fi «общественной» и брандмауэр блокирует порт 8081): `npx expo start --tunnel`. Туннель идёт через интернет, `@expo/ngrok` уже в devDependencies.

Сразу работает: сканирование штрихкода, поиск товара в Open Food Facts, разбор состава с оценкой, ручной ввод состава, свои продукты, история, поиск, профиль с аллергиями. Всё считается на телефоне.

Чего в Expo Go нет (это ограничения самого Expo Go, а не приложения):

| Ограничение | Что делать |
|---|---|
| Нет OCR на устройстве, состав с фото не читается | Вводите состав вручную или укажите ключ Google Cloud Vision в профиле — тогда читается и кириллица |
| Локальная база не шифруется | Соберите приложение (ниже): там SQLCipher |

### В браузере

```bash
npx expo start --web
```

Тот же код, камера — веб-камера компьютера. Удобно, чтобы посмотреть экраны без телефона.

### Своя сборка (нужна для OCR на устройстве и шифрования)

- Node.js 20+.
- **Android:** [Android Studio](https://developer.android.com/studio): при установке отметьте Android SDK и Android Virtual Device. После установки задайте переменную `ANDROID_HOME` (обычно `C:\Users\<вы>\AppData\Local\Android\Sdk`) и добавьте `%ANDROID_HOME%\platform-tools` в `PATH`. JDK 17 входит в Android Studio. Нужен эмулятор или телефон с включённой «Отладкой по USB».
- **iOS:** macOS с Xcode 16+ и CocoaPods. На Windows iOS-сборку делайте в облаке через EAS Build (ниже) или пользуйтесь Expo Go.

### Первый запуск

```bash
cd mobile
npm install
```

Этого достаточно: без `.env` приложение работает автономно, backend не нужен.

Чтобы подключить свой сервер, создайте `.env` из `.env.example` и укажите адрес backend:

| Где запускаете | `EXPO_PUBLIC_API_URL` |
|---|---|
| Эмулятор Android | `http://10.0.2.2:8000` |
| Симулятор iOS | `http://localhost:8000` |
| Реальный телефон | `http://<IP компьютера в Wi-Fi>:8000` (Windows: `ipconfig`) |

### Android — локальная сборка

```bash
npx expo run:android              # эмулятор или телефон по USB
npx expo run:android --device     # выбрать устройство из списка
```

**Windows: пробелы и длинные пути.** Нативная часть (NDK, CMake, codegen) ненадёжна, если в пути к проекту есть пробел (например, `C:\Users\Eldar Rapikh\...`) или он длиннее 260 символов. Собирайте из клона по короткому пути без пробелов:

```bat
git clone "C:\Users\<вы>\projects\sostav" C:\sb
cd /d C:\sb\mobile
npm ci
npx expo run:android
```

`subst` и junction-ссылки не помогают: Node разрешает их в исходный путь, и codegen React Native падает с ошибкой `this and base files have different roots`.

Первая сборка занимает 5–15 минут, потом Metro обновляет JS мгновенно. Сканер штрихкодов и OCR нужно проверять на реальном телефоне: на эмуляторе камера виртуальная. На телефонах без сервисов Google (например, Huawei) OCR на устройстве недоступен, и приложение отправляет фото на сервер.

### Проверки без сборки

```bash
npm run typecheck
npm test                                               # анализ на телефоне = анализ на сервере (102 эталона), штрихкоды, OFF, аллергены профиля
npx expo-doctor
npx expo export --platform android --output-dir dist   # собрать JS-бандл и проверить импорты
```

### iOS — локальная сборка (только macOS)

```bash
npx expo run:ios                  # симулятор
npx expo run:ios --device         # iPhone по кабелю; нужна Apple ID подпись в Xcode
```

Камеры в симуляторе iOS нет, сканирование проверяется только на iPhone.

### Сборка в облаке EAS (iOS с Windows, APK для тестировщиков)

```bash
npm install -g eas-cli
eas login
eas init
eas build --profile development --platform android   # APK с dev-клиентом
eas build --profile development --platform ios        # нужен аккаунт Apple Developer
npx expo start --dev-client                           # затем открыть приложение на телефоне
```

В `eas.json` в профиле `development` замените `EXPO_PUBLIC_API_URL` на адрес своего компьютера.

### HTTP и HTTPS

Для разработки подходит `http://` в локальной сети. Для тестовых и production-сборок backend должен работать по **HTTPS**: Android и iOS по умолчанию блокируют незашифрованный трафик в release-сборках.

---

## 3. Данные и приватность

- **Автономный режим:** всё хранится только на телефоне. В интернет уходят лишь штрихкод (в Open Food Facts) и фото состава (в Google Cloud Vision), причём фото только если пользователь сам указал ключ. Требование закона РК о хранении данных на территории Казахстана здесь не возникает: сервера с данными пользователей нет.
- **Профиль аллергий** хранится только в SecureStore телефона (Keychain / Android Keystore) и на сервер не отправляется. Совпадения считаются на устройстве.
- **Локальная история и кэш** лежат в SQLite, зашифрованной SQLCipher. Ключ генерируется на устройстве.
- **На сервере** хранится только анонимный токен устройства и история сканов, без имени, телефона и почты. `DELETE /api/v1/me` удаляет аккаунт вместе с историей.
- **Хостинг:** Закон РК «О персональных данных и их защите» (ст. 12) требует хранить персональные данные граждан РК на территории Казахстана. Разместите PostgreSQL в казахстанском дата-центре и уточните у юриста, распространяется ли требование на анонимную историю.
- **Open Food Facts** распространяется по лицензии ODbL: в карточках товаров из OFF показывается атрибуция.
