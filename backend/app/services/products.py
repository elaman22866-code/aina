"""Продукты: поиск по штрихкоду, импорт из Open Food Facts, сохранение разбора, карточка."""

import re
import uuid
from datetime import UTC, datetime

from sqlalchemy import delete, func, or_, select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.domain.analysis import Analysis, AnalyzedIngredient, analyze_text
from app.domain.classifier import Classification
from app.domain.lexicon import EntryKind, Lexicon, Risk
from app.domain.parser import PARSER_VERSION
from app.domain.presenter import IngredientNode, present_classification, present_ingredient
from app.models import (
    Allergen,
    Product,
    ProductAllergen,
    ProductClassification,
    ProductImage,
    ProductIngredient,
    ProductIngredientText,
    ProductSubmission,
)
from app.models.base import (
    AllergenOrigin,
    AllergenPresence,
    ImageKind,
    MediaSource,
    ProductSource,
    ProductStatus,
    SubmissionStatus,
    TextOrigin,
)
from app.services.lexicon_store import LexiconStore
from app.services.off_client import OffClient, OffProduct

# ---------- штрихкоды ----------


def normalize_barcode(raw: str) -> str | None:
    """GTIN-8/12/13/14 → каноническая форма с проверкой контрольной цифры. None — не штрихкод."""
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12:  # UPC-A → EAN-13
        digits = "0" + digits
    elif len(digits) == 14 and digits.startswith("0"):
        digits = digits[1:]
    if len(digits) not in (8, 13, 14) or not _gtin_checksum_ok(digits):
        return None
    return digits


def _gtin_checksum_ok(digits: str) -> bool:
    body, check = digits[:-1], int(digits[-1])
    total = sum(int(d) * (3 if i % 2 == 0 else 1) for i, d in enumerate(reversed(body)))
    return (10 - total % 10) % 10 == check


# ---------- чтение ----------


async def find_by_barcode(session: AsyncSession, barcode: str) -> Product | None:
    product = await session.scalar(select(Product).where(Product.barcode == barcode))
    # Слитые дубликаты ведут на основную запись.
    hops = 0
    while product is not None and product.status == ProductStatus.MERGED and hops < 5:
        product = await session.get(Product, product.merged_into_id)
        hops += 1
    if product is not None and product.status == ProductStatus.HIDDEN:
        return None
    return product


async def pending_submission_for(session: AsyncSession, barcode: str) -> ProductSubmission | None:
    return await session.scalar(
        select(ProductSubmission)
        .where(
            ProductSubmission.barcode == barcode,
            ProductSubmission.status.in_([SubmissionStatus.PENDING, SubmissionStatus.IN_REVIEW]),
        )
        .order_by(ProductSubmission.created_at.desc())
        .limit(1)
    )


_trigram_available: bool | None = None


async def _has_trigram(session: AsyncSession) -> bool:
    """pg_trgm есть в production; во встроенной dev-базе его может не быть — тогда поиск по подстроке."""
    global _trigram_available
    if _trigram_available is None:
        _trigram_available = bool(await session.scalar(text("SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'")))
    return _trigram_available


async def search_products(session: AsyncSession, query: str, limit: int = 20) -> list[Product]:
    query = query.strip()
    digits = re.sub(r"\D", "", query)
    if digits and len(digits) >= 4 and len(digits) == len(query.replace(" ", "")):
        stmt = select(Product).where(Product.barcode.startswith(digits))
    elif await _has_trigram(session):
        needle = query.lower()
        # word_similarity + индекс gin_trgm_ops: находит «сникерс» в «батончик сникерс 50 г» и с опечаткой.
        stmt = (
            select(Product)
            .where(
                or_(
                    Product.search_text.contains(needle, autoescape=True),
                    Product.search_text.op("%>")(needle),
                )
            )
            .order_by(func.word_similarity(needle, Product.search_text).desc())
        )
    else:
        stmt = select(Product).where(Product.search_text.contains(query.lower(), autoescape=True))
    stmt = stmt.where(Product.status == ProductStatus.ACTIVE).limit(limit)
    return list((await session.scalars(stmt.options(selectinload(Product.classification)))).all())


# ---------- запись разбора ----------


async def store_analysis(
    session: AsyncSession,
    product: Product,
    text_row: ProductIngredientText,
    analysis: Analysis,
    version_id: int | None,
) -> ProductClassification:
    await session.execute(delete(ProductIngredient).where(ProductIngredient.text_id == text_row.id))

    async def insert(items: list[AnalyzedIngredient], parent_id: int | None) -> None:
        for a in items:
            entry = a.match.entry
            row = ProductIngredient(
                text_id=text_row.id,
                parent_id=parent_id,
                position=a.item.position,
                raw_token=a.item.raw_token[:500],
                normalized_token=a.item.normalized_token[:300],
                function_label=a.item.function_label,
                percent=a.item.percent if a.item.percent is not None and a.item.percent <= 100 else None,
                e_codes=a.item.e_codes,
                additive_id=entry.id if entry and entry.kind is EntryKind.ADDITIVE else None,
                ingredient_id=entry.id if entry and entry.kind is EntryKind.INGREDIENT else None,
                match_method=a.match.method.value,
                match_score=a.match.score if entry else None,
            )
            session.add(row)
            if a.children:
                await session.flush()
                await insert(a.children, row.id)

    await insert(analysis.ingredients, None)
    text_row.parser_version = analysis.parse.parser_version
    text_row.parsed_at = datetime.now(UTC)

    classification = await _upsert_classification(session, product.id, analysis.classification, version_id)
    await _replace_derived_allergens(session, product.id, analysis)
    await session.flush()
    return classification


async def _upsert_classification(
    session: AsyncSession, product_id: uuid.UUID, c: Classification, version_id: int | None
) -> ProductClassification:
    row = await session.get(ProductClassification, product_id)
    if row is None:
        row = ProductClassification(product_id=product_id)
        session.add(row)
    row.version_id = version_id
    row.parser_version = PARSER_VERSION
    row.score = c.score
    row.overall = c.overall.value
    row.counts = c.counts
    row.coverage = c.coverage
    row.highlights = c.highlights
    row.computed_at = datetime.now(UTC)
    return row


async def _replace_derived_allergens(session: AsyncSession, product_id: uuid.UUID, analysis: Analysis) -> None:
    await session.execute(
        delete(ProductAllergen).where(
            ProductAllergen.product_id == product_id,
            ProductAllergen.origin == AllergenOrigin.DERIVED,
        )
    )
    codes = {*analysis.allergens_contains, *analysis.allergens_may_contain}
    if not codes:
        return
    ids = dict((await session.execute(select(Allergen.code, Allergen.id).where(Allergen.code.in_(codes)))).all())
    existing = {
        (a.allergen_id, a.presence)
        for a in await session.scalars(select(ProductAllergen).where(ProductAllergen.product_id == product_id))
    }
    for presence, group in (
        (AllergenPresence.CONTAINS, analysis.allergens_contains),
        (AllergenPresence.MAY_CONTAIN, analysis.allergens_may_contain),
    ):
        for code in group:
            if code in ids and (ids[code], presence) not in existing:
                session.add(
                    ProductAllergen(
                        product_id=product_id,
                        allergen_id=ids[code],
                        presence=presence,
                        origin=AllergenOrigin.DERIVED,
                    )
                )


async def primary_text(session: AsyncSession, product_id: uuid.UUID) -> ProductIngredientText | None:
    return await session.scalar(
        select(ProductIngredientText).where(
            ProductIngredientText.product_id == product_id, ProductIngredientText.is_primary
        )
    )


async def reanalyze_product(
    session: AsyncSession, product: Product, lexicon: Lexicon, version_id: int | None
) -> ProductClassification | None:
    text_row = await primary_text(session, product.id)
    if text_row is None:
        return None
    analysis = analyze_text(text_row.raw_text, lexicon)
    return await store_analysis(session, product, text_row, analysis, version_id)


# ---------- импорт из Open Food Facts ----------


async def import_off_product(
    session: AsyncSession, off: OffProduct, lexicon: Lexicon, version_id: int | None
) -> Product:
    product = Product(
        barcode=off.barcode,
        name=off.name,
        brand=off.brand,
        quantity=off.quantity,
        countries=off.countries,
        source=ProductSource.OFF,
        off_synced_at=datetime.now(UTC),
    )
    session.add(product)
    await session.flush()

    for kind, url in ((ImageKind.FRONT, off.image_front_url), (ImageKind.INGREDIENTS, off.image_ingredients_url)):
        if url:
            session.add(ProductImage(product_id=product.id, kind=kind, url=url, source=MediaSource.OFF))

    await _add_off_allergens(session, product.id, off)

    if off.ingredients_text:
        text_row = ProductIngredientText(
            product_id=product.id,
            lang=off.ingredients_lang,
            raw_text=off.ingredients_text,
            origin=TextOrigin.OFF,
            is_primary=True,
        )
        session.add(text_row)
        await session.flush()
        await store_analysis(session, product, text_row, analyze_text(off.ingredients_text, lexicon), version_id)
    return product


async def _add_off_allergens(session: AsyncSession, product_id: uuid.UUID, off: OffProduct) -> None:
    tags = {*off.allergen_tags, *off.trace_tags}
    if not tags:
        return
    by_tag = dict(
        (await session.execute(select(Allergen.off_tag, Allergen.id).where(Allergen.off_tag.in_(tags)))).all()
    )
    seen: set[tuple[int, str]] = set()
    for presence, group in (
        (AllergenPresence.CONTAINS, off.allergen_tags),
        (AllergenPresence.MAY_CONTAIN, off.trace_tags),
    ):
        for tag in group:
            allergen_id = by_tag.get(tag)
            if allergen_id and (allergen_id, presence) not in seen:
                seen.add((allergen_id, presence))
                session.add(
                    ProductAllergen(
                        product_id=product_id,
                        allergen_id=allergen_id,
                        presence=presence,
                        origin=AllergenOrigin.OFF,
                    )
                )


async def get_or_fetch(
    session: AsyncSession, barcode: str, off_client: OffClient, store: LexiconStore
) -> Product | None:
    product = await find_by_barcode(session, barcode)
    if product is not None:
        return product
    off = await off_client.get_product(barcode)
    if off is None or not (off.name or off.ingredients_text):
        return None
    lexicon = await store.get(session)
    product = await import_off_product(session, off, lexicon, store.version_id)
    await session.commit()
    return product


# ---------- карточка ----------


async def build_card(session: AsyncSession, product: Product, store: LexiconStore, lang: str) -> dict:
    lexicon = await store.get(session)
    text_row = await primary_text(session, product.id)
    classification = await session.get(ProductClassification, product.id)

    stale = classification is None or (
        classification.version_id != store.version_id or classification.parser_version != PARSER_VERSION
    )
    if text_row is not None and stale:
        # Ленивый пересчёт: карточка никогда не показывает оценку по устаревшему словарю.
        classification = await reanalyze_product(session, product, lexicon, store.version_id)
        await session.commit()

    nodes: list[IngredientNode] = []
    if text_row is not None:
        rows = (
            await session.scalars(
                select(ProductIngredient).where(ProductIngredient.text_id == text_row.id).order_by(ProductIngredient.id)
            )
        ).all()
        nodes = _rows_to_tree(rows, lexicon)

    allergens = (
        await session.execute(
            select(Allergen.code, ProductAllergen.presence)
            .join(Allergen, Allergen.id == ProductAllergen.allergen_id)
            .where(ProductAllergen.product_id == product.id)
        )
    ).all()
    contains = sorted({code for code, p in allergens if p == AllergenPresence.CONTAINS})
    may_contain = sorted({code for code, p in allergens if p == AllergenPresence.MAY_CONTAIN} - set(contains))

    images = (await session.scalars(select(ProductImage).where(ProductImage.product_id == product.id))).all()

    return {
        "id": str(product.id),
        "barcode": product.barcode,
        "name": _localized(product.name, lang),
        "brand": product.brand,
        "quantity": product.quantity,
        "source": product.source,
        "images": {img.kind: img.url for img in images},
        "classification": _present_stored_classification(classification, lexicon, lang),
        "ingredients": [present_ingredient(n, lang) for n in nodes],
        "ingredients_text": text_row.raw_text if text_row else None,
        "allergens": {"contains": contains, "may_contain": may_contain},
        "dictionary_version": lexicon.version,
    }


def product_summary(product: Product, lang: str) -> dict:
    c = product.classification
    return {
        "id": str(product.id),
        "barcode": product.barcode,
        "name": _localized(product.name, lang),
        "brand": product.brand,
        "score": c.score if c else None,
        "overall": c.overall if c else "unknown",
    }


def _rows_to_tree(rows: list[ProductIngredient], lexicon: Lexicon) -> list[IngredientNode]:
    nodes: dict[int, IngredientNode] = {}
    roots: list[IngredientNode] = []
    for row in rows:
        entry = None
        if row.additive_id:
            entry = lexicon.get(EntryKind.ADDITIVE, row.additive_id)
        elif row.ingredient_id:
            entry = lexicon.get(EntryKind.INGREDIENT, row.ingredient_id)
        node = IngredientNode(
            raw_token=row.raw_token,
            name=row.normalized_token,
            function_label=row.function_label,
            percent=float(row.percent) if row.percent is not None else None,
            entry=entry,
            match_method=row.match_method,
            match_score=row.match_score,
        )
        nodes[row.id] = node
        parent = nodes.get(row.parent_id) if row.parent_id else None
        (parent.children if parent else roots).append(node)
    return roots


def _present_stored_classification(row: ProductClassification | None, lexicon: Lexicon, lang: str) -> dict:
    if row is None:
        return {"score": None, "overall": "unknown", "counts": {}, "coverage": 0.0, "highlights": []}
    c = Classification(
        score=row.score,
        overall=Risk(row.overall),
        counts=row.counts,
        coverage=row.coverage,
        highlights=row.highlights,
    )
    return present_classification(c, lexicon, lang)


def _localized(values: dict, lang: str) -> str | None:
    return values.get(lang) or values.get("ru") or values.get("kk") or values.get("en") or None
