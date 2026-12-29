"""Нормализация текста состава и Е-кодов.

Модуль чистый (без БД и I/O) — его используют парсер, сопоставитель и загрузчик словаря,
чтобы ключи в лексиконе и токены из OCR приводились к одной форме.
"""

import re
import unicodedata

# Кириллица, визуально совпадающая с латиницей. OCR и производители пишут «Е330» кириллицей.
_CYR_TO_LAT_E = {"Е": "E", "е": "E"}
_SUFFIX_LOOKALIKES = {"а": "a", "с": "c", "е": "e"}

# Внутри числа OCR путает ноль с буквой О, тройку с З: «Е33О». Латинские l/I сюда
# не входят — они неотличимы от римской цифры подвида («E450I»).
_DIGIT_LOOKALIKES = str.maketrans({"O": "0", "o": "0", "О": "0", "о": "0", "З": "3", "з": "3"})

_ROMAN = r"i{1,3}|iv|vi{0,3}|ix|x"
E_CODE_RE = re.compile(
    rf"""
    (?<![A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі])   # не часть слова
    [EЕ]                                    # латинская или кириллическая E
    \s?[-‐–]?\s?                            # «E-330», «E 330»
    (?P<num>[1-9][0-9OОЗ]{{2,3}})           # 100–1999, с допуском OCR-путаницы
    (?P<suffix>[a-hасе])?                   # E150d, E161h; кириллические а/с/е
    (?:\s?\((?P<roman_p>{_ROMAN})\)|(?P<roman>{_ROMAN}))?   # E160a(ii), E450iii
    (?![A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі0-9])  # и не начало следующего слова
    """,
    re.VERBOSE | re.IGNORECASE,
)

# Латинские буквы, которые в русском или казахском слове стоят вместо похожей кириллической:
# «Cахар», «peгулятор», «өсiмдiк». r → г, n → п, u → и — частая путаница распознавания текста с фото.
_LATIN_TO_CYRILLIC = dict(
    zip(
        "ABCEHIKMOPTXYabcehikmnoprtuxy",
        "АВСЕНІКМОРТХУаьсеһікмпоргтиху",
        strict=True,
    )
)
# Кириллические буквы, у которых есть латинский двойник: по ним язык слова не определить.
_CYRILLIC_TWINS = frozenset("АВЕКМНОРСТУХІҺавекмнорстухіһ")
_LETTERS = "A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі"
# Слово вплотную к цифре — это Е-код или единица измерения: «E160аi» трогать нельзя.
_WORD_RE = re.compile(rf"(?<![{_LETTERS}0-9])[{_LETTERS}]{{2,}}(?![{_LETTERS}0-9])")

_SPACES_RE = re.compile(r"\s+")
_PUNCT_EDGES_RE = re.compile(r"^[\s.,;:*•·\-–—]+|[\s.,;:*•·\-–—]+$")


def canonical_e_code(num: str, suffix: str | None = None, roman: str | None = None) -> str | None:
    """Собирает каноническую форму: «E150d», «E160a(ii)». None — если номер вне E100–E1999."""
    digits = num.translate(_DIGIT_LOOKALIKES)
    if not digits.isdigit():
        return None
    value = int(digits)
    if not 100 <= value <= 1999:
        return None
    code = f"E{value}"
    if suffix:
        code += _SUFFIX_LOOKALIKES.get(suffix.lower(), suffix.lower())
    if roman:
        code += f"({roman.lower()})"
    return code


def find_e_codes(text: str) -> list[str]:
    """Все Е-коды из фрагмента в порядке появления, без дублей."""
    seen: dict[str, None] = {}
    for m in E_CODE_RE.finditer(text):
        code = canonical_e_code(m.group("num"), m.group("suffix"), m.group("roman_p") or m.group("roman"))
        if code:
            seen.setdefault(code, None)
    return list(seen)


def strip_e_codes(text: str) -> str:
    return E_CODE_RE.sub(" ", text)


def _fix_word(match: re.Match[str]) -> str:
    word = match.group()
    latin = [ch for ch in word if ch.isascii()]
    if not latin or any(ch not in _LATIN_TO_CYRILLIC for ch in latin):
        return word
    certain = any(not ch.isascii() and ch not in _CYRILLIC_TWINS for ch in word)
    if not certain and len(word) - len(latin) < len(latin):
        return word
    return "".join(_LATIN_TO_CYRILLIC.get(ch, ch) for ch in word)


def fix_lookalikes(text: str) -> str:
    """Заменяет латинские буквы кириллическими внутри смешанных слов.

    Слово считается русским или казахским, если в нём есть буква без латинского двойника
    или кириллицы не меньше, чем латиницы.
    """
    return _WORD_RE.sub(_fix_word, text)


def normalize_text(text: str) -> str:
    """Ключ для сопоставления: NFKC, двойники, нижний регистр, ё→е, одиночные пробелы, без краевой пунктуации."""
    text = fix_lookalikes(unicodedata.normalize("NFKC", text)).lower().replace("ё", "е")
    text = _SPACES_RE.sub(" ", text)
    return _PUNCT_EDGES_RE.sub("", text)


def word_bag_key(text: str) -> str:
    """Ключ без учёта порядка слов: «масло пальмовое» == «пальмовое масло»."""
    return " ".join(sorted(normalize_text(text).split()))
