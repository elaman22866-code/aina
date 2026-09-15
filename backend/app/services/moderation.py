"""Очередь модерации: одобрение заявки превращает OCR-скан в продукт общей базы."""

from dataclasses import dataclass
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.analysis import analyze_text
from app.models import (
    ModerationAction,
    Product,
    ProductImage,
    ProductIngredientText,
    ProductSubmission,
    ScanHistory,
    StaffUser,
)
from app.models.base import (
    MediaSource,
    ModerationActionKind,
    ProductSource,
    SubmissionStatus,
    TextOrigin,
)
from app.services.lexicon_store import LexiconStore
from app.services.products import find_by_barcode, normalize_barcode, store_analysis


class ModerationError(Exception):
    pass


@dataclass
class ApprovalInput:
    name: str
    brand: str | None
    barcode: str | None
    ingredients_text: str
    lang: str = "ru"


async def list_queue(session: AsyncSession, limit: int = 100) -> list[ProductSubmission]:
    return list(
        (
            await session.scalars(
                select(ProductSubmission)
                .where(ProductSubmission.status.in_([SubmissionStatus.PENDING, SubmissionStatus.IN_REVIEW]))
                .order_by(ProductSubmission.created_at)
                .limit(limit)
            )
        ).all()
    )


async def claim(session: AsyncSession, submission: ProductSubmission, staff: StaffUser) -> None:
    if submission.claimed_by not in (None, staff.id) and submission.status == SubmissionStatus.IN_REVIEW:
        raise ModerationError("Заявку уже проверяет другой модератор")
    submission.claimed_by = staff.id
    submission.status = SubmissionStatus.IN_REVIEW
    session.add(ModerationAction(submission_id=submission.id, staff_id=staff.id, action=ModerationActionKind.CLAIM))


async def approve(
    session: AsyncSession,
    submission: ProductSubmission,
    staff: StaffUser,
    data: ApprovalInput,
    store: LexiconStore,
) -> Product:
    if submission.status in (SubmissionStatus.APPROVED, SubmissionStatus.REJECTED):
        raise ModerationError("Заявка уже закрыта")
    if not data.ingredients_text.strip():
        raise ModerationError("Состав не может быть пустым")
    if data.lang not in ("ru", "kk", "en"):
        raise ModerationError(f"Неизвестный язык текста: {data.lang}")
    if not data.name.strip():
        raise ModerationError("Название не может быть пустым")

    barcode = normalize_barcode(data.barcode) if data.barcode else None
    if data.barcode and barcode is None:
        raise ModerationError(f"Штрихкод {data.barcode} не прошёл проверку контрольной цифры")

    product = None
    if submission.existing_product_id:
        product = await session.get(Product, submission.existing_product_id)
    if product is None and barcode:
        product = await find_by_barcode(session, barcode)

    if product is None:
        product = Product(
            barcode=barcode,
            name={data.lang: data.name.strip()},
            brand=(data.brand or "").strip() or None,
            source=ProductSource.SUBMISSION,
        )
        session.add(product)
        await session.flush()
    else:
        product.name = {**product.name, data.lang: data.name.strip()}
        product.brand = product.brand or (data.brand or "").strip() or None
        await session.execute(
            update(ProductIngredientText).where(ProductIngredientText.product_id == product.id).values(is_primary=False)
        )

    for kind, url in (submission.images or {}).items():
        session.add(ProductImage(product_id=product.id, kind=kind, url=url, source=MediaSource.USER))

    text_row = ProductIngredientText(
        product_id=product.id,
        lang=data.lang,
        raw_text=data.ingredients_text.strip(),
        origin=TextOrigin.MODERATOR,
        ocr_confidence=submission.ocr_confidence,
        submission_id=submission.id,
        is_primary=True,
    )
    session.add(text_row)
    await session.flush()

    lexicon = await store.get(session)
    await store_analysis(session, product, text_row, analyze_text(text_row.raw_text, lexicon), store.version_id)

    diff = {
        field: {"from": before, "to": after}
        for field, before, after in (
            ("name", submission.proposed_name, data.name),
            ("brand", submission.proposed_brand, data.brand),
            ("barcode", submission.barcode, barcode),
            ("ingredients_text", submission.effective_text, data.ingredients_text),
        )
        if (before or "") != (after or "")
    }
    submission.status = SubmissionStatus.APPROVED
    submission.resulting_product_id = product.id
    submission.reviewed_at = datetime.now(UTC)
    submission.claimed_by = staff.id
    session.add(
        ModerationAction(submission_id=submission.id, staff_id=staff.id, action=ModerationActionKind.APPROVE, diff=diff)
    )

    # Все сканы этой заявки теперь ведут на полноценную карточку.
    await session.execute(
        update(ScanHistory).where(ScanHistory.submission_id == submission.id).values(product_id=product.id)
    )

    if barcode:
        duplicates = await session.scalars(
            select(ProductSubmission).where(
                ProductSubmission.barcode == barcode,
                ProductSubmission.id != submission.id,
                ProductSubmission.status.in_([SubmissionStatus.PENDING, SubmissionStatus.IN_REVIEW]),
            )
        )
        for dup in duplicates:
            dup.status = SubmissionStatus.DUPLICATE
            dup.resulting_product_id = product.id
            dup.reviewed_at = datetime.now(UTC)
            await session.execute(
                update(ScanHistory).where(ScanHistory.submission_id == dup.id).values(product_id=product.id)
            )

    await session.commit()
    return product


async def reject(session: AsyncSession, submission: ProductSubmission, staff: StaffUser, reason: str) -> None:
    if submission.status in (SubmissionStatus.APPROVED, SubmissionStatus.REJECTED):
        raise ModerationError("Заявка уже закрыта")
    submission.status = SubmissionStatus.REJECTED
    submission.reject_reason = reason.strip() or "Без причины"
    submission.reviewed_at = datetime.now(UTC)
    submission.claimed_by = staff.id
    session.add(
        ModerationAction(
            submission_id=submission.id,
            staff_id=staff.id,
            action=ModerationActionKind.REJECT,
            diff={"reason": submission.reject_reason},
        )
    )
    await session.commit()
