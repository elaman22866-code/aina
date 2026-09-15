import uuid
from datetime import UTC, datetime
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, File, HTTPException, Request, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.api.deps import LangDep, SessionDep, StoreDep, UserDep
from app.config import get_settings
from app.domain.analysis import analyze_text
from app.domain.presenter import present_analysis
from app.models import Product, ProductSubmission, ScanHistory, User
from app.models.base import SubmissionStatus
from app.schemas import DeviceRegisterIn, DeviceRegisterOut, ScanSyncIn, SubmissionIn
from app.services.auth import issue_device_token
from app.services.products import normalize_barcode
from app.services.rate_limit import DEVICE_REGISTRATION_PER_IP, SUBMISSIONS_PER_DEVICE, client_ip, enforce

router = APIRouter()

MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_TYPES = {"image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


# ---------- устройства ----------


@router.post("/devices", response_model=DeviceRegisterOut, tags=["users"])
async def register_device(body: DeviceRegisterIn, request: Request, session: SessionDep):
    """Анонимная регистрация: без имени, телефона и почты."""
    enforce(f"devices:ip:{client_ip(request)}", DEVICE_REGISTRATION_PER_IP)
    user = User(locale=body.locale)
    session.add(user)
    await session.commit()
    return DeviceRegisterOut(user_id=user.id, token=issue_device_token(user.id))


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT, tags=["users"])
async def delete_me(user: UserDep, session: SessionDep):
    """Удаление аккаунта: история сканов удаляется каскадом, заявки обезличиваются."""
    await session.delete(user)
    await session.commit()


# ---------- заявки на модерацию ----------


@router.post("/submissions", status_code=status.HTTP_201_CREATED, tags=["submissions"])
async def create_submission(body: SubmissionIn, session: SessionDep, store: StoreDep, lang: LangDep, user: UserDep):
    """Заявка требует токен устройства: так к ней применяются лимиты и только автор может добавить фото."""
    enforce(f"submissions:device:{user.id}", SUBMISSIONS_PER_DEVICE)
    barcode = None
    if body.barcode:
        barcode = normalize_barcode(body.barcode)
        if barcode is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Некорректный штрихкод")

    existing = await session.scalar(select(Product.id).where(Product.barcode == barcode)) if barcode else None
    lexicon = await store.get(session)
    text = body.edited_text or body.ocr_text
    preview = present_analysis(analyze_text(text, lexicon), lexicon, lang)

    submission = ProductSubmission(
        user_id=user.id,
        barcode=barcode,
        existing_product_id=existing,
        proposed_name=body.proposed_name,
        proposed_brand=body.proposed_brand,
        ocr_text=body.ocr_text,
        ocr_engine=body.ocr_engine,
        ocr_confidence=body.ocr_confidence,
        edited_text=body.edited_text,
        lang=body.lang,
        parsed_preview=preview,
    )
    session.add(submission)
    await session.commit()
    return {"id": str(submission.id), "status": submission.status, "preview": preview}


@router.post("/submissions/{submission_id}/images/{kind}", tags=["submissions"])
async def upload_submission_image(
    submission_id: uuid.UUID,
    kind: Literal["front", "ingredients"],
    session: SessionDep,
    user: UserDep,
    file: Annotated[UploadFile, File()],
):
    submission = await session.get(ProductSubmission, submission_id)
    if submission is None or submission.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Заявка не найдена")
    if submission.status not in (SubmissionStatus.PENDING, SubmissionStatus.IN_REVIEW):
        raise HTTPException(status.HTTP_409_CONFLICT, "Заявка уже рассмотрена, фото изменить нельзя")
    extension = ALLOWED_IMAGE_TYPES.get(file.content_type or "")
    if extension is None:
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Поддерживаются JPEG, PNG и WebP")
    data = await file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Фото больше 5 МБ")

    settings = get_settings()
    # Имя файла генерирует сервер — пользовательское имя в путь не попадает.
    relative = Path("submissions") / str(submission.id) / f"{kind}{extension}"
    target = settings.media_dir / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)

    url = f"{settings.media_base_url}/{relative.as_posix()}"
    submission.images = {**(submission.images or {}), kind: url}
    await session.commit()
    return {"url": url}


# ---------- история ----------


@router.post("/scans/sync", tags=["history"])
async def sync_scans(body: ScanSyncIn, user: UserDep, session: SessionDep):
    """Идемпотентная выгрузка истории с устройства: повторная отправка не создаёт дублей."""
    now = datetime.now(UTC)
    # Ссылки от клиента проверяем: несуществующий продукт или чужая заявка не должны ронять запрос.
    product_ids = {s.product_id for s in body.scans if s.product_id}
    submission_ids = {s.submission_id for s in body.scans if s.submission_id}
    known_products = (
        set((await session.scalars(select(Product.id).where(Product.id.in_(product_ids)))).all())
        if product_ids
        else set()
    )
    own_submissions = (
        set(
            (
                await session.scalars(
                    select(ProductSubmission.id).where(
                        ProductSubmission.id.in_(submission_ids), ProductSubmission.user_id == user.id
                    )
                )
            ).all()
        )
        if submission_ids
        else set()
    )
    for scan in body.scans:
        product_id = scan.product_id if scan.product_id in known_products else None
        submission_id = scan.submission_id if scan.submission_id in own_submissions else None
        insert_stmt = insert(ScanHistory).values(
            id=scan.id,
            user_id=user.id,
            product_id=product_id,
            submission_id=submission_id,
            mode=scan.mode,
            barcode=scan.barcode,
            score_seen=scan.score_seen,
            risk_seen=scan.risk_seen,
            recognition_ms=scan.recognition_ms,
            scanned_at=scan.scanned_at,
            synced_at=now,
        )
        stmt = insert_stmt.on_conflict_do_update(
            index_elements=[ScanHistory.id],
            # После одобрения заявки сервер сам проставил product_id — пустое значение с устройства его не затирает.
            set_={
                "product_id": func.coalesce(insert_stmt.excluded.product_id, ScanHistory.product_id),
                "synced_at": now,
            },
            # Чужой id скана не перезаписываем.
            where=ScanHistory.user_id == user.id,
        )
        await session.execute(stmt)
    await session.commit()
    return {"synced": len(body.scans)}


@router.get("/scans", tags=["history"])
async def list_scans(user: UserDep, session: SessionDep, lang: LangDep, limit: int = 100):
    rows = (
        await session.execute(
            select(ScanHistory, Product)
            .outerjoin(Product, Product.id == ScanHistory.product_id)
            .where(ScanHistory.user_id == user.id)
            .order_by(ScanHistory.scanned_at.desc())
            .limit(min(limit, 500))
        )
    ).all()
    await session.commit()  # last_seen_at
    return {
        "items": [
            {
                "id": str(scan.id),
                "mode": scan.mode,
                "barcode": scan.barcode,
                "product_id": str(scan.product_id) if scan.product_id else None,
                "submission_id": str(scan.submission_id) if scan.submission_id else None,
                "name": (product.name.get(lang) or product.name.get("ru")) if product else None,
                "score_seen": scan.score_seen,
                "risk_seen": scan.risk_seen,
                "scanned_at": scan.scanned_at.isoformat(),
            }
            for scan, product in rows
        ]
    }
