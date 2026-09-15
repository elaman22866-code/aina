from fastapi import APIRouter, Request, Response
from sqlalchemy import select

from app.api.deps import SessionDep, StoreDep
from app.domain.lexicon import EntryKind
from app.models import Allergen, IngredientAlias

router = APIRouter(prefix="/dictionary", tags=["dictionary"])


@router.get("/version")
async def dictionary_version(session: SessionDep, store: StoreDep):
    lexicon = await store.get(session)
    return {"version": lexicon.version, "entries": len(lexicon)}


@router.get("/export")
async def export_dictionary(request: Request, response: Response, session: SessionDep, store: StoreDep):
    """Полный словарь для офлайн-кэша на телефоне. ETag = версия: без изменений отвечаем 304."""
    lexicon = await store.get(session)
    etag = f'"dict-{lexicon.version}"'
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    response.headers["ETag"] = etag

    aliases: dict[tuple[str, int], list[str]] = {}
    for alias in await session.scalars(select(IngredientAlias)):
        key = ("additive", alias.additive_id) if alias.additive_id else ("ingredient", alias.ingredient_id)
        aliases.setdefault(key, []).append(alias.alias)

    allergens = (await session.scalars(select(Allergen).order_by(Allergen.id))).all()
    entries = sorted(lexicon.entries(), key=lambda e: (e.kind.value, e.key))
    return {
        "version": lexicon.version,
        "additives": [
            _entry_json(e, aliases.get(("additive", e.id), [])) for e in entries if e.kind is EntryKind.ADDITIVE
        ],
        "ingredients": [
            _entry_json(e, aliases.get(("ingredient", e.id), [])) for e in entries if e.kind is EntryKind.INGREDIENT
        ],
        "allergens": [{"code": a.code, "name": a.name} for a in allergens],
    }


def _entry_json(entry, aliases: list[str]) -> dict:
    return {
        "id": entry.id,
        "key": entry.key,
        "name": entry.name,
        "risk": entry.risk.value,
        "rationale": entry.rationale,
        "allergens": list(entry.allergens),
        "aliases": aliases,
    }
