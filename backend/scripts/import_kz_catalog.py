"""Загрузка собранной базы продуктов Казахстана (kz-food-db/output/kz_food.sqlite) в PostgreSQL.

    uv run python scripts/import_kz_catalog.py
    uv run python scripts/import_kz_catalog.py --db ../../kz-food-db/output/kz_food.sqlite --only-with-ingredients
    uv run python scripts/import_kz_catalog.py --relevance kz,kz_made,kz_shelf,kz_registered --limit 5000

Каждый товар проходит тот же разбор состава, классификацию и аллергены, что и импорт из Open Food Facts.
Уже существующие штрихкоды пропускаются. Товары из Open Food Facts получают source='off';
составы из магазинов (Arbuz, ВкусВилл, METRO, Edostavka) — source='manual', origin='manual':
отдельного значения для каталожного импорта в схеме пока нет.
"""

import argparse
import asyncio
import sqlite3
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.models import Product, ProductIngredientText  # noqa: E402
from app.models.base import MediaSource, ProductSource, TextOrigin  # noqa: E402
from app.models import ProductImage  # noqa: E402
from app.services.lexicon_store import LexiconStore  # noqa: E402
from app.services.off_client import _COUNTRY_CODES, OffProduct  # noqa: E402
from app.services.products import import_off_product, normalize_barcode  # noqa: E402

DEFAULT_DB = Path(__file__).resolve().parents[3] / "kz-food-db" / "output" / "kz_food.sqlite"
BATCH = 200


def tags(value: str | None) -> list[str]:
    return [t if ":" in t else f"en:{t}" for t in (value or "").split(",") if t]


def row_to_off(row: sqlite3.Row, barcode: str) -> tuple[OffProduct, bool]:
    """Строка kz_food.sqlite → OffProduct. Второе значение — данные из Open Food Facts (а не из магазинов)."""
    keys = row.keys()
    get = lambda k: row[k] if k in keys else None  # noqa: E731
    name = {lang: get(f"name_{lang}") for lang in ("ru", "kk", "en") if get(f"name_{lang}")}
    main_name = get("name")
    if main_name and main_name not in name.values():
        lang_key = "ru" if any("а" <= ch.lower() <= "я" for ch in main_name) else "en"
        name.setdefault(lang_key, main_name)
    text, lang = None, "und"
    for code in ("ru", "kk", "en"):
        if get(f"ingredients_{code}"):
            text, lang = get(f"ingredients_{code}"), code
            break
    if text is None and get("ingredients_text"):
        text = get("ingredients_text")
        lang = "ru" if any("а" <= ch.lower() <= "я" for ch in text) else "und"
    countries = [_COUNTRY_CODES.get(c, c) for c in (get("countries") or "").split(",") if c]
    from_off = (get("source") or "").startswith("openfoodfacts")
    off = OffProduct(
        barcode=barcode,
        name=name,
        brand=get("brand"),
        quantity=get("quantity"),
        countries=countries or (["KZ"] if get("on_kz_shelf") else []),
        ingredients_text=text,
        ingredients_lang=lang,
        image_front_url=get("image_front_url"),
        image_ingredients_url=get("image_ingredients_url"),
        allergen_tags=tags(get("allergens")),
        trace_tags=tags(get("traces")),
    )
    return off, from_off


async def run(db_path: Path, relevance: list[str] | None, only_with_ingredients: bool, limit: int) -> None:
    src = sqlite3.connect(db_path)
    src.row_factory = sqlite3.Row
    where, params = [], []
    if relevance:
        where.append(f"kz_relevance IN ({','.join('?' * len(relevance))})")
        params += relevance
    if only_with_ingredients:
        where.append("has_ingredients = 1")
    sql = "SELECT * FROM products" + (" WHERE " + " AND ".join(where) if where else "")
    sql += " ORDER BY coalesce(on_kz_shelf, 0) DESC, has_ingredients DESC" + (f" LIMIT {int(limit)}" if limit else "")
    rows = src.execute(sql, params).fetchall()
    print(f"Товаров к загрузке: {len(rows)}", flush=True)

    store = LexiconStore()
    imported = skipped = 0
    for start in range(0, len(rows), BATCH):
        async with SessionLocal() as session:
            lexicon = await store.get(session)
            batch = rows[start:start + BATCH]
            barcodes = {normalize_barcode(r["barcode"]) for r in batch} - {None}
            existing = set((await session.scalars(select(Product.barcode).where(Product.barcode.in_(barcodes)))).all())
            for row in batch:
                barcode = normalize_barcode(row["barcode"])
                if barcode is None or barcode in existing:
                    skipped += 1
                    continue
                off, from_off = row_to_off(row, barcode)
                if not (off.name or off.ingredients_text):
                    skipped += 1
                    continue
                product = await import_off_product(session, off, lexicon, store.version_id)
                if not from_off:
                    product.source = ProductSource.MANUAL
                    product.off_synced_at = None
                    for text_row in (await session.scalars(
                            select(ProductIngredientText).where(ProductIngredientText.product_id == product.id))).all():
                        text_row.origin = TextOrigin.MANUAL
                    for image in (await session.scalars(
                            select(ProductImage).where(ProductImage.product_id == product.id))).all():
                        image.source = MediaSource.MODERATOR
                existing.add(barcode)
                imported += 1
            await session.commit()
        print(f"  {min(start + BATCH, len(rows))}/{len(rows)}: загружено {imported}, пропущено {skipped}", flush=True)
    print(f"Готово: загружено {imported}, пропущено {skipped}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--db", type=Path, default=DEFAULT_DB)
    ap.add_argument("--relevance", help="через запятую: kz,kz_made,kz_shelf,kz_registered,eaeu")
    ap.add_argument("--only-with-ingredients", action="store_true")
    ap.add_argument("--limit", type=int, default=0)
    args = ap.parse_args()
    if not args.db.exists():
        sys.exit(f"Не найдена база {args.db}. Сначала соберите её в kz-food-db (README).")
    asyncio.run(run(args.db, args.relevance.split(",") if args.relevance else None,
                    args.only_with_ingredients, args.limit))


if __name__ == "__main__":
    main()
