"""Превращение результата анализа в JSON для карточки продукта.

Одна функция обслуживает и предпросмотр OCR (из Analysis), и карточку из базы
(из сохранённых строк product_ingredients): имена, цвет и пояснения всегда берутся
из текущего словаря, поэтому пересчёт не требует повторного сканирования.
"""

from dataclasses import dataclass, field

from app.domain.analysis import Analysis, AnalyzedIngredient
from app.domain.classifier import Classification
from app.domain.lexicon import DictEntry, EntryKind, Lexicon, Risk


@dataclass
class IngredientNode:
    """Общее представление ингредиента: из Analysis или из строки БД."""

    raw_token: str
    name: str
    function_label: str | None
    percent: float | None
    entry: DictEntry | None
    match_method: str
    match_score: float | None
    children: list["IngredientNode"] = field(default_factory=list)


def nodes_from_analysis(items: list[AnalyzedIngredient]) -> list[IngredientNode]:
    return [
        IngredientNode(
            raw_token=a.item.raw_token,
            name=a.item.normalized_token,
            function_label=a.item.function_label,
            percent=a.item.percent,
            entry=a.match.entry,
            match_method=a.match.method.value,
            match_score=a.match.score if a.match.entry else None,
            children=nodes_from_analysis(a.children),
        )
        for a in items
    ]


def present_ingredient(node: IngredientNode, lang: str) -> dict:
    entry = node.entry
    risk = entry.risk if entry else Risk.UNKNOWN
    has_children = bool(node.children)
    return {
        "text": node.raw_token,
        "name": node.name,
        "function_label": node.function_label,
        "percent": node.percent,
        # Составной ингредиент без собственного совпадения оценивается по вложенным.
        "risk": None if has_children and not entry else risk.value,
        "match": (
            {
                "kind": entry.kind.value,
                "key": entry.key,
                "name": entry.localized_name(lang),
                "explanation": _localized(entry.rationale, lang),
                "method": node.match_method,
                "confidence": node.match_score,
                "allergens": list(entry.allergens),
            }
            if entry
            else None
        ),
        "children": [present_ingredient(child, lang) for child in node.children],
    }


def present_classification(c: Classification, lexicon: Lexicon, lang: str) -> dict:
    highlights = []
    for h in c.highlights:
        entry = lexicon.get(EntryKind(h["kind"]), h["id"])
        highlights.append(
            {
                **h,
                "name": entry.localized_name(lang) if entry else h["key"],
                "explanation": _localized(entry.rationale, lang) if entry else None,
            }
        )
    return {
        "score": c.score,
        "overall": c.overall.value,
        "counts": c.counts,
        "coverage": c.coverage,
        "highlights": highlights,
    }


def present_analysis(analysis: Analysis, lexicon: Lexicon, lang: str) -> dict:
    return {
        "classification": present_classification(analysis.classification, lexicon, lang),
        "ingredients": [present_ingredient(n, lang) for n in nodes_from_analysis(analysis.ingredients)],
        "allergens": {
            "contains": analysis.allergens_contains,
            "may_contain": analysis.allergens_may_contain,
        },
        "dictionary_version": analysis.lexicon_version,
        "parser_version": analysis.parse.parser_version,
    }


def _localized(values: dict[str, str], lang: str) -> str | None:
    return values.get(lang) or values.get("ru") or values.get("en") or None
