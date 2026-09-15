"""Загрузка словаря из PostgreSQL в память и его обновление при смене версии."""

import asyncio
import time
from collections import defaultdict

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.lexicon import DictEntry, EntryKind, Lexicon, Risk
from app.models import (
    Additive,
    Allergen,
    DictionaryVersion,
    Ingredient,
    IngredientAlias,
    IngredientAllergen,
)
from app.models.base import DictionaryStatus

VERSION_CHECK_INTERVAL_SECONDS = 30
# Порядок важен: при конфликте синонимов выигрывает первый загруженный.
_ALIAS_SOURCE_PRIORITY = {"manual": 0, "moderator": 1, "off": 2}


async def current_version(session: AsyncSession) -> DictionaryVersion | None:
    return await session.scalar(select(DictionaryVersion).where(DictionaryVersion.status == DictionaryStatus.CURRENT))


async def load_lexicon(session: AsyncSession) -> tuple[Lexicon, int | None]:
    version = await current_version(session)
    lexicon = Lexicon(version=version.version if version else "none")

    allergen_codes = dict((await session.execute(select(Allergen.id, Allergen.code))).all())
    additive_allergens: dict[int, list[str]] = defaultdict(list)
    ingredient_allergens: dict[int, list[str]] = defaultdict(list)
    for link in await session.scalars(select(IngredientAllergen)):
        code = allergen_codes[link.allergen_id]
        if link.additive_id:
            additive_allergens[link.additive_id].append(code)
        else:
            ingredient_allergens[link.ingredient_id].append(code)

    aliases: dict[tuple[EntryKind, int], list[str]] = defaultdict(list)
    rows = (await session.scalars(select(IngredientAlias))).all()
    for alias in sorted(rows, key=lambda a: _ALIAS_SOURCE_PRIORITY.get(a.source, 9)):
        key = (
            (EntryKind.ADDITIVE, alias.additive_id)
            if alias.additive_id
            else (EntryKind.INGREDIENT, alias.ingredient_id)
        )
        aliases[key].append(alias.alias)

    for a in await session.scalars(select(Additive)):
        entry = DictEntry(
            kind=EntryKind.ADDITIVE,
            id=a.id,
            key=a.code,
            name=a.name,
            risk=Risk(a.risk),
            rationale=a.rationale or {},
            allergens=tuple(additive_allergens[a.id]),
        )
        lexicon.add_entry(entry, aliases[(EntryKind.ADDITIVE, a.id)])

    for i in await session.scalars(select(Ingredient)):
        entry = DictEntry(
            kind=EntryKind.INGREDIENT,
            id=i.id,
            key=i.slug,
            name=i.name,
            risk=Risk(i.risk),
            rationale=i.rationale or {},
            allergens=tuple(ingredient_allergens[i.id]),
        )
        lexicon.add_entry(entry, aliases[(EntryKind.INGREDIENT, i.id)])

    return lexicon, version.id if version else None


class LexiconStore:
    """Кэш словаря на процесс. Раз в 30 секунд сверяет id текущей версии с базой."""

    def __init__(self) -> None:
        self._lexicon: Lexicon | None = None
        self._version_id: int | None = None
        self._checked_at = 0.0
        self._lock = asyncio.Lock()

    @property
    def version_id(self) -> int | None:
        return self._version_id

    async def get(self, session: AsyncSession) -> Lexicon:
        if self._lexicon is not None and time.monotonic() - self._checked_at < VERSION_CHECK_INTERVAL_SECONDS:
            return self._lexicon
        async with self._lock:
            version = await current_version(session)
            version_id = version.id if version else None
            if self._lexicon is None or version_id != self._version_id:
                self._lexicon, self._version_id = await load_lexicon(session)
            self._checked_at = time.monotonic()
        return self._lexicon

    def invalidate(self) -> None:
        self._lexicon = None


lexicon_store = LexiconStore()
