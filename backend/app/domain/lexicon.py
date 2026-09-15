"""Словарь добавок и ингредиентов в памяти.

Весь словарь — несколько тысяч записей, поэтому сервер держит его в памяти и перечитывает
при смене dictionary_versions. Тот же формат уходит на телефон для офлайн-кэша.
"""

from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from enum import StrEnum

from app.domain.normalize import normalize_text, word_bag_key


class Risk(StrEnum):
    GREEN = "green"
    YELLOW = "yellow"
    RED = "red"
    UNKNOWN = "unknown"


class EntryKind(StrEnum):
    ADDITIVE = "additive"
    INGREDIENT = "ingredient"


@dataclass(frozen=True)
class DictEntry:
    kind: EntryKind
    id: int
    key: str  # E-код для добавки, slug для ингредиента
    name: dict[str, str]
    risk: Risk
    rationale: dict[str, str] = field(default_factory=dict)
    allergens: tuple[str, ...] = ()

    def localized_name(self, lang: str) -> str:
        return self.name.get(lang) or self.name.get("ru") or self.name.get("en") or self.key


def trigrams(text: str) -> set[str]:
    """Триграммы в стиле pg_trgm: по словам, с двумя пробелами в начале и одним в конце."""
    grams: set[str] = set()
    for word in normalize_text(text).split():
        padded = f"  {word} "
        grams.update(padded[i : i + 3] for i in range(len(padded) - 2))
    return grams


class Lexicon:
    def __init__(self, version: str = "dev"):
        self.version = version
        self._by_id: dict[tuple[EntryKind, int], DictEntry] = {}
        self._by_code: dict[str, DictEntry] = {}
        self._by_alias: dict[str, DictEntry] = {}
        self._by_bag: dict[str, DictEntry] = {}
        self._alias_grams: dict[str, set[str]] = {}
        self._gram_index: dict[str, set[str]] = defaultdict(set)

    def add_entry(self, entry: DictEntry, aliases: Iterable[str] = ()) -> None:
        self._by_id[(entry.kind, entry.id)] = entry
        if entry.kind is EntryKind.ADDITIVE:
            self._by_code[entry.key.upper()] = entry
        names = [*entry.name.values(), *aliases]
        if entry.kind is EntryKind.INGREDIENT:
            names.append(entry.key.replace("-", " "))
        for alias in names:
            self.add_alias(alias, entry)

    def add_alias(self, alias: str, entry: DictEntry) -> None:
        key = normalize_text(alias)
        if not key:
            return
        # Первая запись выигрывает: ручные синонимы загружаются раньше автоматических.
        self._by_alias.setdefault(key, entry)
        self._by_bag.setdefault(word_bag_key(key), entry)
        if key not in self._alias_grams:
            grams = trigrams(key)
            self._alias_grams[key] = grams
            for g in grams:
                self._gram_index[g].add(key)

    def by_code(self, code: str) -> DictEntry | None:
        entry = self._by_code.get(code.upper())
        if entry is None and "(" in code:
            # E160a(ii) нет в словаре — берём родительский E160a.
            entry = self._by_code.get(code.split("(")[0].upper())
        return entry

    def by_alias(self, text: str) -> DictEntry | None:
        key = normalize_text(text)
        return self._by_alias.get(key) or self._by_bag.get(word_bag_key(key))

    def fuzzy(self, text: str, threshold: float) -> tuple[DictEntry, float] | None:
        """Лучшее совпадение по сходству триграмм (как similarity() в pg_trgm)."""
        grams = trigrams(text)
        if not grams:
            return None
        candidates: set[str] = set()
        for g in grams:
            candidates |= self._gram_index.get(g, set())
        best_key, best_score = None, 0.0
        # sorted: при равном сходстве выигрывает меньший ключ, независимо от порядка множества.
        for key in sorted(candidates):
            other = self._alias_grams[key]
            score = len(grams & other) / len(grams | other)
            if score > best_score:
                best_key, best_score = key, score
        if best_key is None or best_score < threshold:
            return None
        return self._by_alias[best_key], best_score

    @classmethod
    def from_export(cls, data: dict) -> "Lexicon":
        """Словарь из JSON-выгрузки (GET /dictionary/export, mobile/assets/dictionary.json).

        Порядок как в LexiconStore: сначала добавки, затем ингредиенты. Телефон строит
        лексикон так же (mobile/src/lib/analysis/lexicon.ts).
        """
        lexicon = cls(version=data["version"])
        for kind, group in ((EntryKind.ADDITIVE, "additives"), (EntryKind.INGREDIENT, "ingredients")):
            for item in data[group]:
                entry = DictEntry(
                    kind=kind,
                    id=item["id"],
                    key=item["key"],
                    name=item["name"],
                    risk=Risk(item["risk"]),
                    rationale=item["rationale"],
                    allergens=tuple(item["allergens"]),
                )
                lexicon.add_entry(entry, item["aliases"])
        return lexicon

    def get(self, kind: EntryKind, id_: int) -> DictEntry | None:
        return self._by_id.get((kind, id_))

    def entries(self) -> list[DictEntry]:
        return list(self._by_id.values())

    def __len__(self) -> int:
        return len(self._by_id)
