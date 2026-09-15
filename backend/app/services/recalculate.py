"""Фоновый пересчёт продуктов после публикации новой версии словаря или парсера.

Разбор дешёвый (микросекунды на состав), поэтому пересчёт всегда идёт от raw_text:
один путь для обоих случаев, без риска рассинхронизации сохранённых токенов.
"""

import logging

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.parser import PARSER_VERSION
from app.models import Product, ProductClassification, ProductIngredientText
from app.services.lexicon_store import LexiconStore
from app.services.products import reanalyze_product

log = logging.getLogger(__name__)


async def recalculate_stale(session: AsyncSession, store: LexiconStore, batch_size: int = 500) -> int:
    lexicon = await store.get(session)
    version_id = store.version_id
    total = 0
    while True:
        stale_ids = (
            await session.scalars(
                select(Product.id)
                .join(
                    ProductIngredientText,
                    (ProductIngredientText.product_id == Product.id) & ProductIngredientText.is_primary,
                )
                .outerjoin(ProductClassification, ProductClassification.product_id == Product.id)
                .where(
                    or_(
                        ProductClassification.product_id.is_(None),
                        ProductClassification.version_id.is_distinct_from(version_id),
                        ProductClassification.parser_version != PARSER_VERSION,
                    )
                )
                .limit(batch_size)
            )
        ).all()
        if not stale_ids:
            return total
        for product_id in stale_ids:
            product = await session.get(Product, product_id)
            await reanalyze_product(session, product, lexicon, version_id)
        await session.commit()
        total += len(stale_ids)
        log.info("Пересчитано продуктов: %s", total)
