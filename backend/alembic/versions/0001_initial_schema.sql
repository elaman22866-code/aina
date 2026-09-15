-- Начальная схема сканера состава. Перечисления — text + CHECK, а не PG ENUM:
-- значение можно убрать или переименовать обычной миграцией.

-- pg_trgm и trigram-индексы создаются в 0001_initial_schema.py, если расширение доступно.

-- ============ Домен 1: словарь ============

CREATE TABLE dictionary_versions (
    id           serial PRIMARY KEY,
    version      text NOT NULL UNIQUE,
    status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'current', 'archived')),
    published_at timestamptz,
    changelog    text,
    created_at   timestamptz NOT NULL DEFAULT now()
);
-- Текущей может быть только одна версия.
CREATE UNIQUE INDEX dictionary_versions_single_current
    ON dictionary_versions ((true)) WHERE status = 'current';

CREATE TABLE data_sources (
    id           serial PRIMARY KEY,
    code         text NOT NULL UNIQUE,
    name         text NOT NULL,
    url          text,
    license      text,
    retrieved_at timestamptz
);

CREATE TABLE additives (
    id                 serial PRIMARY KEY,
    code               text NOT NULL UNIQUE,
    code_num           integer NOT NULL CHECK (code_num BETWEEN 100 AND 1999),
    name               jsonb NOT NULL CHECK (name ?| array['ru', 'en']),
    functional_classes text[] NOT NULL DEFAULT '{}',
    risk               text NOT NULL DEFAULT 'unknown'
                       CHECK (risk IN ('green', 'yellow', 'red', 'unknown')),
    rationale          jsonb NOT NULL DEFAULT '{}',
    iarc_group         text CHECK (iarc_group IN ('1', '2A', '2B', '3')),
    efsa_adi_mg_kg     numeric CHECK (efsa_adi_mg_kg >= 0),
    review_status      text NOT NULL DEFAULT 'auto'
                       CHECK (review_status IN ('auto', 'needs_review', 'approved')),
    conflict_notes     text,
    version_id         integer REFERENCES dictionary_versions (id),
    updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX additives_code_num ON additives (code_num);
CREATE INDEX additives_needs_review ON additives (code_num) WHERE review_status = 'needs_review';

CREATE TABLE additive_source_facts (
    id           bigserial PRIMARY KEY,
    additive_id  integer NOT NULL REFERENCES additives (id) ON DELETE CASCADE,
    source_id    integer NOT NULL REFERENCES data_sources (id),
    fact         text NOT NULL,
    value        jsonb,
    retrieved_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (additive_id, source_id, fact)
);

CREATE TABLE additive_regulations (
    additive_id  integer NOT NULL REFERENCES additives (id) ON DELETE CASCADE,
    jurisdiction text NOT NULL,
    status       text NOT NULL
                 CHECK (status IN ('allowed', 'restricted', 'warning_label', 'banned')),
    note         jsonb NOT NULL DEFAULT '{}',
    source_id    integer REFERENCES data_sources (id),
    PRIMARY KEY (additive_id, jurisdiction)
);

CREATE TABLE ingredients (
    id              serial PRIMARY KEY,
    slug            text NOT NULL UNIQUE,
    off_taxonomy_id text UNIQUE,
    parent_id       integer REFERENCES ingredients (id),
    name            jsonb NOT NULL CHECK (name ?| array['ru', 'en']),
    risk            text NOT NULL DEFAULT 'unknown'
                    CHECK (risk IN ('green', 'yellow', 'red', 'unknown')),
    rationale       jsonb NOT NULL DEFAULT '{}',
    version_id      integer REFERENCES dictionary_versions (id)
);

CREATE TABLE ingredient_aliases (
    id            serial PRIMARY KEY,
    alias         text NOT NULL,
    lang          text NOT NULL CHECK (lang IN ('ru', 'kk', 'en', 'und')),
    additive_id   integer REFERENCES additives (id) ON DELETE CASCADE,
    ingredient_id integer REFERENCES ingredients (id) ON DELETE CASCADE,
    source        text NOT NULL DEFAULT 'off' CHECK (source IN ('off', 'manual', 'moderator')),
    CHECK (num_nonnulls(additive_id, ingredient_id) = 1),
    UNIQUE (alias, lang)
);

CREATE TABLE allergens (
    id      serial PRIMARY KEY,
    code    text NOT NULL UNIQUE,
    name    jsonb NOT NULL,
    off_tag text
);

CREATE TABLE ingredient_allergens (
    id            serial PRIMARY KEY,
    allergen_id   integer NOT NULL REFERENCES allergens (id) ON DELETE CASCADE,
    additive_id   integer REFERENCES additives (id) ON DELETE CASCADE,
    ingredient_id integer REFERENCES ingredients (id) ON DELETE CASCADE,
    CHECK (num_nonnulls(additive_id, ingredient_id) = 1)
);
CREATE UNIQUE INDEX ingredient_allergens_additive
    ON ingredient_allergens (allergen_id, additive_id) WHERE additive_id IS NOT NULL;
CREATE UNIQUE INDEX ingredient_allergens_ingredient
    ON ingredient_allergens (allergen_id, ingredient_id) WHERE ingredient_id IS NOT NULL;

-- ============ Домен 2: продукты ============

CREATE TABLE products (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    barcode        text UNIQUE,
    name           jsonb NOT NULL DEFAULT '{}',
    brand          text,
    quantity       text,
    countries      text[] NOT NULL DEFAULT '{}',
    source         text NOT NULL CHECK (source IN ('off', 'submission', 'manual')),
    status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'merged')),
    merged_into_id uuid REFERENCES products (id),
    off_synced_at  timestamptz,
    search_text    text GENERATED ALWAYS AS (
        lower(coalesce(name->>'ru', '') || ' ' || coalesce(name->>'kk', '') || ' '
              || coalesce(name->>'en', '') || ' ' || coalesce(brand, ''))
    ) STORED,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    CHECK (status <> 'merged' OR merged_into_id IS NOT NULL)
);

CREATE TABLE product_images (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    kind       text NOT NULL CHECK (kind IN ('front', 'ingredients', 'nutrition')),
    url        text NOT NULL,
    source     text NOT NULL CHECK (source IN ('off', 'user', 'moderator')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_images_product ON product_images (product_id);

-- ============ Домен 3: пользователи ============
-- Профиль аллергий на сервере не хранится: подсветка считается на устройстве.

CREATE TABLE users (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auth         text NOT NULL DEFAULT 'device' CHECK (auth IN ('device', 'phone', 'email')),
    contact_enc  bytea,
    contact_hash bytea UNIQUE,
    locale       text NOT NULL DEFAULT 'ru' CHECK (locale IN ('ru', 'kk', 'en')),
    created_at   timestamptz NOT NULL DEFAULT now(),
    last_seen_at timestamptz,
    deleted_at   timestamptz,
    CHECK (auth = 'device' OR contact_hash IS NOT NULL)
);

-- ============ Домен 4: модерация ============

CREATE TABLE staff_users (
    id            serial PRIMARY KEY,
    email         text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role          text NOT NULL DEFAULT 'moderator' CHECK (role IN ('moderator', 'admin')),
    is_active     boolean NOT NULL DEFAULT true,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE product_submissions (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              uuid REFERENCES users (id) ON DELETE SET NULL,
    barcode              text,
    existing_product_id  uuid REFERENCES products (id),
    proposed_name        text,
    proposed_brand       text,
    images               jsonb NOT NULL DEFAULT '{}',
    ocr_text             text NOT NULL,
    ocr_engine           text NOT NULL CHECK (ocr_engine IN ('mlkit', 'gcv')),
    ocr_confidence       real,
    edited_text          text,
    lang                 text NOT NULL DEFAULT 'ru',
    parsed_preview       jsonb NOT NULL DEFAULT '{}',
    status               text NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'in_review', 'approved', 'rejected', 'duplicate')),
    claimed_by           integer REFERENCES staff_users (id),
    resulting_product_id uuid REFERENCES products (id),
    reject_reason        text,
    created_at           timestamptz NOT NULL DEFAULT now(),
    reviewed_at          timestamptz
);
CREATE INDEX product_submissions_queue ON product_submissions (created_at)
    WHERE status IN ('pending', 'in_review');
CREATE INDEX product_submissions_barcode ON product_submissions (barcode) WHERE barcode IS NOT NULL;

CREATE TABLE moderation_actions (
    id            bigserial PRIMARY KEY,
    submission_id uuid NOT NULL REFERENCES product_submissions (id) ON DELETE CASCADE,
    staff_id      integer NOT NULL REFERENCES staff_users (id),
    action        text NOT NULL CHECK (action IN ('claim', 'edit', 'approve', 'reject', 'merge')),
    diff          jsonb NOT NULL DEFAULT '{}',
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- ============ Домен 2 (продолжение): состав и оценка ============

CREATE TABLE product_ingredient_texts (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id     uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    lang           text NOT NULL DEFAULT 'und',
    raw_text       text NOT NULL,
    origin         text NOT NULL
                   CHECK (origin IN ('off', 'ocr_mlkit', 'ocr_gcv', 'moderator', 'manual')),
    ocr_confidence real,
    image_id       uuid REFERENCES product_images (id) ON DELETE SET NULL,
    submission_id  uuid REFERENCES product_submissions (id) ON DELETE SET NULL,
    is_primary     boolean NOT NULL DEFAULT false,
    parser_version integer,
    parsed_at      timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX product_ingredient_texts_primary
    ON product_ingredient_texts (product_id) WHERE is_primary;

CREATE TABLE product_ingredients (
    id               bigserial PRIMARY KEY,
    text_id          uuid NOT NULL REFERENCES product_ingredient_texts (id) ON DELETE CASCADE,
    parent_id        bigint REFERENCES product_ingredients (id) ON DELETE CASCADE,
    position         smallint NOT NULL,
    raw_token        text NOT NULL,
    normalized_token text NOT NULL,
    function_label   text,
    percent          numeric CHECK (percent BETWEEN 0 AND 100),
    e_codes          text[] NOT NULL DEFAULT '{}',
    additive_id      integer REFERENCES additives (id) ON DELETE SET NULL,
    ingredient_id    integer REFERENCES ingredients (id) ON DELETE SET NULL,
    match_method     text NOT NULL DEFAULT 'none'
                     CHECK (match_method IN ('e_code', 'alias', 'fuzzy', 'none')),
    match_score      real,
    CHECK (num_nonnulls(additive_id, ingredient_id) <= 1)
);
CREATE INDEX product_ingredients_text ON product_ingredients (text_id);
CREATE INDEX product_ingredients_additive ON product_ingredients (additive_id)
    WHERE additive_id IS NOT NULL;

-- Нераспознанные токены по частоте — очередь пополнения словаря.
CREATE VIEW unmatched_tokens AS
SELECT pi.normalized_token,
       count(*)                     AS occurrences,
       count(DISTINCT t.product_id) AS products
FROM product_ingredients pi
JOIN product_ingredient_texts t ON t.id = pi.text_id AND t.is_primary
WHERE pi.match_method = 'none'
  AND NOT EXISTS (SELECT 1 FROM product_ingredients c WHERE c.parent_id = pi.id)
GROUP BY pi.normalized_token
ORDER BY occurrences DESC;

CREATE TABLE product_allergens (
    product_id  uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
    allergen_id integer NOT NULL REFERENCES allergens (id),
    presence    text NOT NULL CHECK (presence IN ('contains', 'may_contain')),
    origin      text NOT NULL CHECK (origin IN ('derived', 'off', 'moderator')),
    PRIMARY KEY (product_id, allergen_id, presence)
);

CREATE TABLE product_classifications (
    product_id     uuid PRIMARY KEY REFERENCES products (id) ON DELETE CASCADE,
    version_id     integer REFERENCES dictionary_versions (id),
    parser_version integer NOT NULL,
    score          smallint CHECK (score BETWEEN 0 AND 100),
    overall        text NOT NULL CHECK (overall IN ('green', 'yellow', 'red', 'unknown')),
    counts         jsonb NOT NULL,
    coverage       real NOT NULL CHECK (coverage BETWEEN 0 AND 1),
    highlights     jsonb NOT NULL DEFAULT '[]',
    computed_at    timestamptz NOT NULL DEFAULT now(),
    CHECK ((overall = 'unknown') = (score IS NULL))
);
CREATE INDEX product_classifications_stale ON product_classifications (version_id, parser_version);

CREATE TABLE scan_history (
    id             uuid PRIMARY KEY,
    user_id        uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    product_id     uuid REFERENCES products (id),
    submission_id  uuid REFERENCES product_submissions (id) ON DELETE SET NULL,
    mode           text NOT NULL CHECK (mode IN ('barcode', 'ocr')),
    barcode        text,
    score_seen     smallint,
    risk_seen      text CHECK (risk_seen IN ('green', 'yellow', 'red', 'unknown')),
    recognition_ms integer CHECK (recognition_ms >= 0),
    scanned_at     timestamptz NOT NULL,
    synced_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX scan_history_user_time ON scan_history (user_id, scanned_at DESC);
CREATE INDEX scan_history_submission ON scan_history (submission_id)
    WHERE submission_id IS NOT NULL;
