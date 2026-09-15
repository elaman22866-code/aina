"""Веб-админка модерации: очередь заявок, спорные добавки, нераспознанные токены."""

import hmac
import uuid
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Request, status
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy import select, text

from app.api.deps import SessionDep, StoreDep
from app.domain.normalize import normalize_text
from app.models import (
    Additive,
    AdditiveSourceFact,
    DataSource,
    Ingredient,
    IngredientAlias,
    ProductSubmission,
    StaffUser,
)
from app.models.base import AliasSource, ReviewStatus
from app.services import moderation
from app.services.auth import (
    issue_csrf_token,
    issue_staff_session,
    read_staff_session,
    verify_password,
)
from app.services.rate_limit import ADMIN_LOGIN_FAILURES_PER_IP, client_ip, limiter

router = APIRouter(prefix="/admin", include_in_schema=False)
templates = Jinja2Templates(directory=Path(__file__).parent / "templates")

SESSION_COOKIE = "sostav_staff"
RISKS = ("green", "yellow", "red", "unknown")


def csrf_token(staff: StaffUser) -> str:
    return issue_csrf_token(staff.id)


async def current_staff(request: Request, session: SessionDep) -> StaffUser:
    staff_id = read_staff_session(request.cookies.get(SESSION_COOKIE, ""))
    staff = await session.get(StaffUser, staff_id) if staff_id else None
    if staff is None or not staff.is_active:
        raise HTTPException(status.HTTP_303_SEE_OTHER, headers={"Location": "/admin/login"})
    return staff


StaffDep = Annotated[StaffUser, Depends(current_staff)]


def check_csrf(staff: StaffUser, token: str) -> None:
    if not hmac.compare_digest(csrf_token(staff), token):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Форма устарела, обновите страницу")


def render(request: Request, name: str, staff: StaffUser | None = None, **context) -> HTMLResponse:
    context.update(staff=staff, csrf=csrf_token(staff) if staff else "")
    return templates.TemplateResponse(request, name, context)


# ---------- вход ----------


@router.get("/login")
async def login_form(request: Request):
    return render(request, "login.html", error=None)


@router.post("/login")
async def login(
    request: Request,
    session: SessionDep,
    email: Annotated[str, Form()],
    password: Annotated[str, Form()],
):
    # Считаем только неудачные попытки: пока лимит исчерпан, пароль даже не проверяется.
    failures_key = f"admin-login:{client_ip(request)}"
    retry_after = limiter.blocked(failures_key, ADMIN_LOGIN_FAILURES_PER_IP)
    if retry_after is not None:
        minutes = int(retry_after // 60) + 1
        return render(request, "login.html", error=f"Слишком много неудачных попыток. Повторите через {minutes} мин.")

    staff = await session.scalar(select(StaffUser).where(StaffUser.email == email.strip().lower()))
    if staff is None or not staff.is_active or not verify_password(staff.password_hash, password):
        limiter.hit(failures_key, ADMIN_LOGIN_FAILURES_PER_IP)
        return render(request, "login.html", error="Неверная почта или пароль")
    limiter.reset(failures_key)
    response = RedirectResponse("/admin/submissions", status_code=status.HTTP_303_SEE_OTHER)
    response.set_cookie(
        SESSION_COOKIE,
        issue_staff_session(staff.id),
        httponly=True,
        samesite="lax",
        secure=request.url.scheme == "https",
        max_age=12 * 3600,
    )
    return response


@router.post("/logout")
async def logout():
    response = RedirectResponse("/admin/login", status_code=status.HTTP_303_SEE_OTHER)
    response.delete_cookie(SESSION_COOKIE)
    return response


@router.get("")
async def admin_root():
    return RedirectResponse("/admin/submissions")


# ---------- очередь заявок ----------


@router.get("/submissions")
async def submissions_queue(request: Request, session: SessionDep, staff: StaffDep):
    queue = await moderation.list_queue(session)
    return render(request, "queue.html", staff, submissions=queue)


@router.get("/submissions/{submission_id}")
async def submission_detail(request: Request, submission_id: uuid.UUID, session: SessionDep, staff: StaffDep):
    submission = await session.get(ProductSubmission, submission_id)
    if submission is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    same_barcode = []
    if submission.barcode:
        same_barcode = (
            await session.scalars(
                select(ProductSubmission).where(
                    ProductSubmission.barcode == submission.barcode,
                    ProductSubmission.id != submission.id,
                )
            )
        ).all()
    return render(request, "submission.html", staff, s=submission, same_barcode=same_barcode, error=None)


@router.post("/submissions/{submission_id}/claim")
async def claim_submission(
    submission_id: uuid.UUID, session: SessionDep, staff: StaffDep, csrf: Annotated[str, Form()]
):
    check_csrf(staff, csrf)
    submission = await session.get(ProductSubmission, submission_id)
    if submission is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    try:
        await moderation.claim(session, submission, staff)
        await session.commit()
    except moderation.ModerationError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    return RedirectResponse(f"/admin/submissions/{submission_id}", status_code=status.HTTP_303_SEE_OTHER)


@router.post("/submissions/{submission_id}/approve")
async def approve_submission(
    request: Request,
    submission_id: uuid.UUID,
    session: SessionDep,
    store: StoreDep,
    staff: StaffDep,
    csrf: Annotated[str, Form()],
    name: Annotated[str, Form()],
    ingredients_text: Annotated[str, Form()],
    lang: Annotated[str, Form()] = "ru",
    brand: Annotated[str, Form()] = "",
    barcode: Annotated[str, Form()] = "",
):
    check_csrf(staff, csrf)
    submission = await session.get(ProductSubmission, submission_id)
    if submission is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    try:
        product = await moderation.approve(
            session,
            submission,
            staff,
            moderation.ApprovalInput(
                name=name, brand=brand or None, barcode=barcode or None, ingredients_text=ingredients_text, lang=lang
            ),
            store,
        )
    except moderation.ModerationError as exc:
        await session.rollback()
        return render(request, "submission.html", staff, s=submission, same_barcode=[], error=str(exc))
    return RedirectResponse(f"/admin/submissions?approved={product.id}", status_code=status.HTTP_303_SEE_OTHER)


@router.post("/submissions/{submission_id}/reject")
async def reject_submission(
    submission_id: uuid.UUID,
    session: SessionDep,
    staff: StaffDep,
    csrf: Annotated[str, Form()],
    reason: Annotated[str, Form()] = "",
):
    check_csrf(staff, csrf)
    submission = await session.get(ProductSubmission, submission_id)
    if submission is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    try:
        await moderation.reject(session, submission, staff, reason)
    except moderation.ModerationError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc
    return RedirectResponse("/admin/submissions", status_code=status.HTTP_303_SEE_OTHER)


# ---------- спорные добавки ----------


@router.get("/additives/review")
async def additives_review(request: Request, session: SessionDep, staff: StaffDep):
    additives = (
        await session.scalars(
            select(Additive)
            .where(Additive.review_status == ReviewStatus.NEEDS_REVIEW)
            .order_by(Additive.code_num, Additive.code)
        )
    ).all()
    facts_rows = (
        await session.execute(
            select(AdditiveSourceFact, DataSource.code)
            .join(DataSource, DataSource.id == AdditiveSourceFact.source_id)
            .where(AdditiveSourceFact.additive_id.in_([a.id for a in additives]))
        )
    ).all()
    facts: dict[int, list[tuple[str, str, object]]] = {}
    for fact, source_code in facts_rows:
        facts.setdefault(fact.additive_id, []).append((source_code, fact.fact, fact.value))
    return render(request, "additives_review.html", staff, additives=additives, facts=facts, risks=RISKS)


@router.post("/additives/{additive_id}/review")
async def review_additive(
    additive_id: int,
    session: SessionDep,
    store: StoreDep,
    staff: StaffDep,
    csrf: Annotated[str, Form()],
    risk: Annotated[str, Form()],
    rationale_ru: Annotated[str, Form()] = "",
):
    check_csrf(staff, csrf)
    if risk not in RISKS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Неизвестный уровень риска")
    additive = await session.get(Additive, additive_id)
    if additive is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    additive.risk = risk
    additive.review_status = ReviewStatus.APPROVED
    if rationale_ru.strip():
        additive.rationale = {**(additive.rationale or {}), "ru": rationale_ru.strip()}
    await session.commit()
    store.invalidate()
    return RedirectResponse("/admin/additives/review", status_code=status.HTTP_303_SEE_OTHER)


# ---------- нераспознанные токены ----------


@router.get("/unmatched")
async def unmatched(request: Request, session: SessionDep, staff: StaffDep):
    rows = (await session.execute(text("SELECT * FROM unmatched_tokens LIMIT 200"))).all()
    return render(request, "unmatched.html", staff, rows=rows, error=None)


@router.post("/aliases")
async def add_alias(
    request: Request,
    session: SessionDep,
    store: StoreDep,
    staff: StaffDep,
    csrf: Annotated[str, Form()],
    alias: Annotated[str, Form()],
    target: Annotated[str, Form()],
    lang: Annotated[str, Form()] = "ru",
):
    """target — Е-код («E621») или slug ингредиента («palm-oil»)."""
    check_csrf(staff, csrf)
    target = target.strip()
    additive = await session.scalar(select(Additive).where(Additive.code.ilike(target)))
    ingredient = None if additive else await session.scalar(select(Ingredient).where(Ingredient.slug == target))
    normalized = normalize_text(alias)
    duplicate = await session.scalar(
        select(IngredientAlias).where(IngredientAlias.alias == normalized, IngredientAlias.lang == lang)
    )
    error = None
    if additive is None and ingredient is None:
        error = f"Не найдено в словаре: {target}"
    elif duplicate is not None:
        error = f"Синоним «{normalized}» уже есть в словаре"
    if error:
        rows = (await session.execute(text("SELECT * FROM unmatched_tokens LIMIT 200"))).all()
        return render(request, "unmatched.html", staff, rows=rows, error=error)
    session.add(
        IngredientAlias(
            alias=normalized,
            lang=lang,
            additive_id=additive.id if additive else None,
            ingredient_id=ingredient.id if ingredient else None,
            source=AliasSource.MODERATOR,
        )
    )
    await session.commit()
    store.invalidate()
    return RedirectResponse("/admin/unmatched", status_code=status.HTTP_303_SEE_OTHER)
