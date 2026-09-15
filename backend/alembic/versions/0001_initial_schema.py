"""Начальная схема: словарь, продукты, пользователи, модерация.

DDL лежит рядом в 0001_initial_schema.sql — его удобнее читать и сверять со схемой в docs/.

Revision ID: 0001
Create Date: 2026-09-14
"""

import logging
from pathlib import Path

from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

log = logging.getLogger("alembic")

_DDL = Path(__file__).with_suffix(".sql")

_TABLES_IN_DROP_ORDER = [
    "scan_history",
    "product_classifications",
    "product_allergens",
    "product_ingredients",
    "product_ingredient_texts",
    "moderation_actions",
    "product_submissions",
    "staff_users",
    "users",
    "product_images",
    "products",
    "ingredient_allergens",
    "allergens",
    "ingredient_aliases",
    "ingredients",
    "additive_regulations",
    "additive_source_facts",
    "additives",
    "data_sources",
    "dictionary_versions",
]

_TRGM_INDEXES = [
    "CREATE INDEX ingredient_aliases_trgm ON ingredient_aliases USING gin (alias gin_trgm_ops)",
    "CREATE INDEX products_search_trgm ON products USING gin (search_text gin_trgm_ops)",
]


def upgrade() -> None:
    # asyncpg не выполняет несколько команд в одном prepared statement — режем по «;».
    # В DDL нет функций и строковых литералов с «;», поэтому простого разбиения достаточно.
    for statement in _DDL.read_text(encoding="utf-8").split(";\n"):
        body = "\n".join(line for line in statement.splitlines() if not line.lstrip().startswith("--")).strip()
        if body:
            # Статический DDL из репозитория, без пользовательского ввода.
            op.execute(body)  # nosemgrep

    # pg_trgm ускоряет поиск по названию и нечёткое сопоставление. В production он обязателен;
    # во встроенной сборке для разработки (scripts/dev_postgres.py) его может не быть.
    bind = op.get_bind()
    available = bind.exec_driver_sql("SELECT 1 FROM pg_available_extensions WHERE name = 'pg_trgm'").scalar()
    if available:
        op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")
        for statement in _TRGM_INDEXES:
            op.execute(statement)
    else:
        log.warning("pg_trgm недоступен: trigram-индексы не созданы, поиск будет медленнее")


def downgrade() -> None:
    op.execute("DROP VIEW IF EXISTS unmatched_tokens")
    for table in _TABLES_IN_DROP_ORDER:
        op.drop_table(table)
