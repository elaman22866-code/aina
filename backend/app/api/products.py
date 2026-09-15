import time
import uuid
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import JSONResponse

from app.api.deps import LangDep, OffDep, SessionDep, StoreDep
from app.domain.analysis import analyze_text
from app.domain.presenter import present_analysis
from app.models import Product
from app.models.base import ProductStatus
from app.schemas import AnalyzeIn
from app.services import products as product_service

router = APIRouter(tags=["products"])


@router.get("/products/barcode/{barcode}")
async def get_by_barcode(barcode: str, session: SessionDep, store: StoreDep, off: OffDep, lang: LangDep):
    """Штрихкод → карточка. Ищет у нас, затем в Open Food Facts; 404 — пора сканировать состав."""
    started = time.perf_counter()
    normalized = product_service.normalize_barcode(barcode)
    if normalized is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Некорректный штрихкод")

    product = await product_service.get_or_fetch(session, normalized, off, store)
    if product is None:
        pending = await product_service.pending_submission_for(session, normalized)
        return JSONResponse(
            status_code=status.HTTP_404_NOT_FOUND,
            content={
                "found": False,
                "barcode": normalized,
                "pending_submission": pending is not None,
                "preview": pending.parsed_preview if pending else None,
            },
        )
    card = await product_service.build_card(session, product, store, lang)
    card["lookup_ms"] = round((time.perf_counter() - started) * 1000)
    return card


@router.get("/products/search")
async def search(
    session: SessionDep,
    lang: LangDep,
    q: Annotated[str, Query(min_length=2, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
):
    found = await product_service.search_products(session, q, limit)
    return {"items": [product_service.product_summary(p, lang) for p in found]}


@router.get("/products/{product_id}")
async def get_product(product_id: uuid.UUID, session: SessionDep, store: StoreDep, lang: LangDep):
    product = await session.get(Product, product_id)
    if product is None or product.status == ProductStatus.HIDDEN:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Продукт не найден")
    if product.status == ProductStatus.MERGED and product.merged_into_id:
        product = await session.get(Product, product.merged_into_id)
    return await product_service.build_card(session, product, store, lang)


@router.post("/analyze")
async def analyze(body: AnalyzeIn, session: SessionDep, store: StoreDep, lang: LangDep):
    """Разбор и оценка произвольного текста состава без записи в базу."""
    lexicon = await store.get(session)
    return present_analysis(analyze_text(body.text, lexicon), lexicon, lang)
