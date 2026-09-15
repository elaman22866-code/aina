import time
from typing import Annotated

from fastapi import APIRouter, File, HTTPException, Request, UploadFile, status

from app.api.deps import LangDep, SessionDep, StoreDep, UserDep
from app.domain.analysis import analyze_text
from app.domain.presenter import present_analysis
from app.services.ocr import OcrUnavailable, recognize_text
from app.services.rate_limit import OCR_PER_DEVICE, OCR_PER_IP, client_ip, enforce

router = APIRouter(tags=["ocr"])

MAX_OCR_IMAGE_BYTES = 4 * 1024 * 1024


@router.post("/ocr")
async def ocr_ingredients(
    request: Request,
    user: UserDep,
    session: SessionDep,
    store: StoreDep,
    lang: LangDep,
    file: Annotated[UploadFile, File(description="JPEG этикетки, длинная сторона ~1600 px")],
):
    """Фото состава → текст (Cloud Vision) → разбор и предварительная оценка.

    Требует токен устройства: так эндпоинт с платным API нельзя дёргать анонимно.
    """
    enforce(f"ocr:device:{user.id}", OCR_PER_DEVICE, "Лимит распознаваний исчерпан")
    enforce(f"ocr:ip:{client_ip(request)}", OCR_PER_IP, "Лимит распознаваний исчерпан")
    if file.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, "Поддерживаются JPEG, PNG и WebP")
    image = await file.read(MAX_OCR_IMAGE_BYTES + 1)
    if len(image) > MAX_OCR_IMAGE_BYTES:
        raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "Фото больше 4 МБ — уменьшите перед отправкой")

    started = time.perf_counter()
    try:
        result = await recognize_text(image)
    except OcrUnavailable as exc:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(exc)) from exc
    ocr_ms = round((time.perf_counter() - started) * 1000)

    lexicon = await store.get(session)
    await session.commit()  # last_seen_at пользователя
    return {
        "text": result.text,
        "confidence": result.confidence,
        "engine": result.engine,
        "ocr_ms": ocr_ms,
        "preview": present_analysis(analyze_text(result.text, lexicon), lexicon, lang) if result.text else None,
    }
