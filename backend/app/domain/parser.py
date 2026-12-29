"""Разбор текста состава на дерево ингредиентов.

Вход — сырой текст с упаковки (из OCR или Open Food Facts), выход — список ParsedIngredient
с вложенностью, процентами, Е-кодами и функциональными классами («эмульгатор: …»).
Парсер ничего не знает о словаре: сопоставление с добавками делает matcher.

При изменении правил разбора увеличивайте PARSER_VERSION — это запустит повторный
разбор raw_text в базе (см. services/recalculate.py).
"""

import re
from dataclasses import dataclass, field

from app.domain.normalize import find_e_codes, fix_lookalikes, normalize_text, strip_e_codes

PARSER_VERSION = 2

_PREFIX_RE = re.compile(
    r"^\s*(?:состав(?:\s+продукта)?|құрамы|ingredients?|ингредиенты)\s*[:\-–—]?\s*",
    re.IGNORECASE,
)

# С этих слов начинается текст, который уже не является списком ингредиентов.
_STOP_MARKERS = [
    r"пищевая\s+(?:и\s+энергетическая\s+)?ценность",
    r"энергетическая\s+ценность",
    r"тағамдық\s+(?:және\s+энергетикалық\s+)?құндылығы",
    r"nutrition(?:al)?\s+(?:facts|information|value)",
    r"срок\s+годности",
    r"сақтау\s+мерзімі",
    r"хранить\s+при",
    r"условия\s+хранения",
    r"изготовитель",
    r"өндіруші",
    r"best\s+before",
]
_STOP_RE = re.compile(r"(?:^|[\s.;])(?:" + "|".join(_STOP_MARKERS) + r")", re.IGNORECASE)

_TRACES_RE = re.compile(
    r"(?:может\s+содержать(?:\s+(?:следы|незначительное\s+количество))?"
    r"|продукт\s+может\s+содержать"
    r"|құрамында\s+.*?\s+болуы\s+мүмкін"
    r"|may\s+contain(?:\s+traces\s+of)?)"
    r"\s*[:\-]?\s*(?P<list>[^.]*)",
    re.IGNORECASE,
)

_PERCENT_RE = re.compile(r"(?:не\s+менее\s+|min\.?\s*|кем\s+дегенде\s+)?(\d+(?:[.,]\d+)?)\s*%")
_HYPHEN_BREAK_RE = re.compile(r"(\w)[-‐]\s*\n\s*(\w)")
_TOP_SEPARATORS = {",", ";"}
_OPEN = {"(": ")", "[": "]", "{": "}"}
_CLOSE = {v: k for k, v in _OPEN.items()}
# Внутри группы «регуляторы кислотности: лимонная кислота и цитрат натрия» союз разделяет элементы.
_CONJUNCTION_RE = re.compile(r"\s+(?:и|және|and)\s+", re.IGNORECASE)


@dataclass
class ParsedIngredient:
    raw_token: str
    name: str
    normalized_token: str
    position: int
    function_label: str | None = None
    percent: float | None = None
    e_codes: list[str] = field(default_factory=list)
    qualifier: str | None = None
    children: list["ParsedIngredient"] = field(default_factory=list)

    def walk(self):
        yield self
        for child in self.children:
            yield from child.walk()


@dataclass
class ParseResult:
    ingredients: list[ParsedIngredient]
    may_contain: list[str]
    parser_version: int = PARSER_VERSION

    def walk(self):
        for item in self.ingredients:
            yield from item.walk()


def parse_ingredients(raw_text: str) -> ParseResult:
    text = _HYPHEN_BREAK_RE.sub(r"\1\2", raw_text or "")
    text = fix_lookalikes(text.replace("\n", " "))
    text = _PREFIX_RE.sub("", text)

    stop = _STOP_RE.search(text)
    if stop:
        text = text[: stop.start()]

    may_contain: list[str] = []
    for m in _TRACES_RE.finditer(text):
        may_contain.extend(t for t in (normalize_text(p) for p in split_top_level(m.group("list"))) if t)
    text = _TRACES_RE.sub("", text)

    return ParseResult(ingredients=_parse_list(text), may_contain=may_contain)


def split_top_level(text: str, separators: set[str] = _TOP_SEPARATORS) -> list[str]:
    """Делит по разделителям только вне скобок. Незакрытые скобки OCR не ломают разбор."""
    parts, buf, stack = [], [], []
    for i, ch in enumerate(text):
        if ch in _OPEN:
            stack.append(ch)
        elif ch in _CLOSE and stack and stack[-1] == _CLOSE[ch]:
            stack.pop()
        is_decimal_comma = ch == "," and 0 < i < len(text) - 1 and text[i - 1].isdigit() and text[i + 1].isdigit()
        if ch in separators and not stack and not is_decimal_comma:
            parts.append("".join(buf))
            buf = []
        else:
            buf.append(ch)
    parts.append("".join(buf))
    return [p.strip() for p in parts if p.strip(" .\t")]


def _parse_list(text: str) -> list[ParsedIngredient]:
    items: list[ParsedIngredient] = []
    group_label: str | None = None

    for chunk in split_top_level(text):
        label, body = _split_label(chunk)
        if label:
            group_label = label
            pieces = _CONJUNCTION_RE.split(body)
        else:
            pieces = [body]
            # Групповая метка переходит на следующие элементы, только если это явно добавки.
            if group_label and not find_e_codes(body):
                group_label = None

        for piece in pieces:
            item = _parse_item(piece, position=len(items))
            if item is None:
                continue
            item.function_label = label or group_label
            items.append(item)
    return items


def _split_label(chunk: str) -> tuple[str | None, str]:
    """«эмульгаторы: E471» → ("эмульгаторы", "E471"). Двоеточие внутри скобок не считается."""
    depth = 0
    for i, ch in enumerate(chunk):
        if ch in _OPEN:
            depth += 1
        elif ch in _CLOSE:
            depth = max(depth - 1, 0)
        elif ch == ":" and depth == 0:
            label = normalize_text(chunk[:i])
            if label and len(label.split()) <= 4 and not find_e_codes(label):
                return label, chunk[i + 1 :]
            break
    return None, chunk


def _parse_item(raw: str, position: int) -> ParsedIngredient | None:
    raw = raw.strip(" .\t")
    if not raw:
        return None

    percent: float | None = None
    children: list[ParsedIngredient] = []
    qualifiers: list[str] = []
    e_codes: list[str] = []

    outer_parts: list[str] = []
    for outer, inner in _split_parentheses(raw):
        outer_parts.append(outer)
        if inner is None:
            continue
        inner_text = inner.strip()
        inner_percent = _PERCENT_RE.fullmatch(inner_text.strip())
        if inner_percent:
            percent = _to_float(inner_percent.group(1))
        elif len(split_top_level(inner_text)) > 1 or _split_label(inner_text)[0]:
            children.extend(_parse_list(inner_text))
        else:
            codes = find_e_codes(inner_text)
            e_codes.extend(codes)
            rest = normalize_text(_PERCENT_RE.sub(" ", strip_e_codes(inner_text)))
            if rest:
                qualifiers.append(rest)

    outer_text = " ".join(outer_parts)
    if percent is None:
        m = _PERCENT_RE.search(outer_text)
        if m:
            percent = _to_float(m.group(1))
    outer_text = _PERCENT_RE.sub(" ", outer_text)

    for code in find_e_codes(outer_text):
        if code not in e_codes:
            e_codes.insert(0, code)
    name = normalize_text(strip_e_codes(outer_text))

    if not name and not e_codes and not children:
        return None
    if not name and qualifiers:
        # «E330 (лимонная кислота)» — название пришло из скобок.
        name = qualifiers.pop(0)

    qualifier = " ".join(qualifiers) or None
    normalized = " ".join(p for p in (name, qualifier) if p)
    return ParsedIngredient(
        raw_token=raw,
        name=name,
        normalized_token=normalized or (e_codes[0] if e_codes else ""),
        position=position,
        percent=percent,
        e_codes=e_codes,
        qualifier=qualifier,
        children=children,
    )


def _split_parentheses(text: str) -> list[tuple[str, str | None]]:
    """Режет «глазурь (сахар, какао) 12%» на [("глазурь ", "сахар, какао"), (" 12%", None)]."""
    result: list[tuple[str, str | None]] = []
    buf: list[str] = []
    inner: list[str] = []
    depth = 0
    for ch in text:
        if ch in _OPEN:
            if depth == 0:
                depth = 1
                continue
            depth += 1
        elif ch in _CLOSE and depth:
            depth -= 1
            if depth == 0:
                result.append(("".join(buf), "".join(inner)))
                buf, inner = [], []
                continue
        (inner if depth else buf).append(ch)
    if depth:
        # Незакрытая скобка — считаем содержимое вложенным списком до конца строки.
        result.append(("".join(buf), "".join(inner)))
    elif buf:
        result.append(("".join(buf), None))
    return result


def _to_float(value: str) -> float:
    return float(value.replace(",", "."))
