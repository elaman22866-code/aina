"""Сопоставление разобранных ингредиентов со словарём."""

from dataclasses import dataclass
from enum import StrEnum

from app.domain.lexicon import DictEntry, Lexicon
from app.domain.parser import ParsedIngredient

FUZZY_THRESHOLD = 0.6
# Короткие токены («соль», «вода») нечётко не сопоставляем: слишком много ложных совпадений.
FUZZY_MIN_LENGTH = 6
# Однословный фрагмент короче 4 букв («и», «из») не ищем в словаре.
MIN_WINDOW_WORD_LENGTH = 4


class MatchMethod(StrEnum):
    E_CODE = "e_code"
    ALIAS = "alias"
    FUZZY = "fuzzy"
    NONE = "none"


@dataclass(frozen=True)
class Match:
    entry: DictEntry | None
    method: MatchMethod
    score: float = 1.0

    @property
    def matched(self) -> bool:
        return self.entry is not None


NO_MATCH = Match(None, MatchMethod.NONE, 0.0)


def match_ingredient(item: ParsedIngredient, lexicon: Lexicon) -> Match:
    # 1. Явный Е-код надёжнее любого названия: «краситель сахарный колер IV (E150d)».
    for code in item.e_codes:
        entry = lexicon.by_code(code)
        if entry:
            return Match(entry, MatchMethod.E_CODE)

    # 2. Точное совпадение с синонимом, затем варианты с уточнением из скобок.
    for candidate in _name_candidates(item):
        entry = lexicon.by_alias(candidate)
        if entry:
            return Match(entry, MatchMethod.ALIAS)

    # 3. Фрагменты названия, от длинных к коротким: функциональный класс часто пишут
    #    без двоеточия — «усилитель вкуса и аромата глутамат натрия».
    for window in _word_windows(item.name):
        entry = lexicon.by_alias(window)
        if entry:
            return Match(entry, MatchMethod.ALIAS, 0.9)

    # 4. Нечёткое — только для достаточно длинных токенов (ошибки OCR).
    for candidate in _name_candidates(item):
        if len(candidate) < FUZZY_MIN_LENGTH:
            continue
        found = lexicon.fuzzy(candidate, FUZZY_THRESHOLD)
        if found:
            entry, score = found
            return Match(entry, MatchMethod.FUZZY, round(score, 3))

    return NO_MATCH


def _word_windows(name: str) -> list[str]:
    """Все непрерывные подпоследовательности слов короче полного названия, длинные первыми."""
    words = name.split()
    windows = []
    for size in range(len(words) - 1, 0, -1):
        for start in range(len(words) - size + 1):
            window = " ".join(words[start : start + size])
            if size > 1 or len(window) >= MIN_WINDOW_WORD_LENGTH:
                windows.append(window)
    return windows


def _name_candidates(item: ParsedIngredient) -> list[str]:
    candidates = [item.normalized_token, item.name]
    if item.qualifier:
        candidates += [item.qualifier, f"{item.qualifier} {item.name}"]
    if item.function_label and item.name:
        candidates.append(f"{item.function_label} {item.name}")
    seen: dict[str, None] = {}
    for c in candidates:
        if c:
            seen.setdefault(c, None)
    return list(seen)
