from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Query, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.models import User
from app.services.auth import read_device_token
from app.services.lexicon_store import LexiconStore, lexicon_store
from app.services.off_client import OffClient

SessionDep = Annotated[AsyncSession, Depends(get_session)]
SUPPORTED_LANGS = ("ru", "kk", "en")


def get_store() -> LexiconStore:
    return lexicon_store


StoreDep = Annotated[LexiconStore, Depends(get_store)]


def get_off_client(request: Request) -> OffClient:
    return request.app.state.off_client


OffDep = Annotated[OffClient, Depends(get_off_client)]


def get_lang(
    lang: Annotated[str | None, Query(pattern="^(ru|kk|en)$")] = None,
    accept_language: Annotated[str | None, Header()] = None,
) -> str:
    if lang:
        return lang
    if accept_language:
        for part in accept_language.split(","):
            code = part.split(";")[0].strip().lower()[:2]
            if code in SUPPORTED_LANGS:
                return code
    return "ru"


LangDep = Annotated[str, Depends(get_lang)]


async def get_current_user(session: SessionDep, authorization: Annotated[str | None, Header()] = None) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Нужен токен устройства")
    user_id = read_device_token(authorization[7:].strip())
    user = await session.get(User, user_id) if user_id else None
    if user is None or user.deleted_at is not None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Токен недействителен, зарегистрируйте устройство заново")
    user.last_seen_at = datetime.now(UTC)
    return user


async def get_optional_user(session: SessionDep, authorization: Annotated[str | None, Header()] = None) -> User | None:
    if not authorization:
        return None
    try:
        return await get_current_user(session, authorization)
    except HTTPException:
        return None


UserDep = Annotated[User, Depends(get_current_user)]
OptionalUserDep = Annotated[User | None, Depends(get_optional_user)]
