"""Полный конвейер: сырой текст → разбор → сопоставление → оценка → аллергены."""

from dataclasses import dataclass

from app.domain.allergens import allergens_in_text
from app.domain.classifier import Classification, ScoredComponent, classify
from app.domain.lexicon import Lexicon
from app.domain.matcher import Match, match_ingredient
from app.domain.normalize import normalize_text
from app.domain.parser import ParsedIngredient, ParseResult, parse_ingredients


@dataclass
class AnalyzedIngredient:
    item: ParsedIngredient
    match: Match
    children: list["AnalyzedIngredient"]


@dataclass
class Analysis:
    parse: ParseResult
    ingredients: list[AnalyzedIngredient]
    classification: Classification
    allergens_contains: list[str]
    allergens_may_contain: list[str]
    lexicon_version: str


def analyze_text(raw_text: str, lexicon: Lexicon) -> Analysis:
    return analyze_parsed(parse_ingredients(raw_text), lexicon)


def analyze_parsed(parse: ParseResult, lexicon: Lexicon) -> Analysis:
    components: list[ScoredComponent] = []

    def visit(item: ParsedIngredient, top_position: int) -> AnalyzedIngredient:
        match = match_ingredient(item, lexicon)
        components.append(ScoredComponent(item, match, top_position))
        children = [visit(child, top_position) for child in item.children]
        return AnalyzedIngredient(item, match, children)

    analyzed = [visit(item, item.position) for item in parse.ingredients]

    contains: dict[str, None] = {}
    for comp in components:
        codes = [
            *(comp.match.entry.allergens if comp.match.entry else ()),
            *allergens_in_text(comp.item.normalized_token),
        ]
        for code in codes:
            contains.setdefault(code, None)

    may_contain: dict[str, None] = {}
    for token in parse.may_contain:
        entry = lexicon.by_alias(token)
        codes = [*(entry.allergens if entry else ()), *allergens_in_text(normalize_text(token))]
        for code in codes:
            if code not in contains:
                may_contain.setdefault(code, None)

    return Analysis(
        parse=parse,
        ingredients=analyzed,
        classification=classify(components),
        allergens_contains=list(contains),
        allergens_may_contain=list(may_contain),
        lexicon_version=lexicon.version,
    )
