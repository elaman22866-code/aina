import pytest

from app.domain.lexicon import DictEntry, EntryKind, Lexicon, Risk


def additive(id_, code, ru, risk, aliases=(), allergens=()):
    return (
        DictEntry(EntryKind.ADDITIVE, id_, code, {"ru": ru}, Risk(risk), allergens=tuple(allergens)),
        list(aliases),
    )


def ingredient(id_, slug, ru, risk, aliases=(), allergens=()):
    return (
        DictEntry(EntryKind.INGREDIENT, id_, slug, {"ru": ru}, Risk(risk), allergens=tuple(allergens)),
        list(aliases),
    )


@pytest.fixture(scope="session")
def lexicon() -> Lexicon:
    lex = Lexicon(version="test")
    for entry, aliases in [
        additive(1, "E330", "лимонная кислота", "green", ["кислота лимонная"]),
        additive(2, "E322", "лецитины", "green", ["лецитин", "лецитин соевый"], ["soy"]),
        additive(3, "E471", "моно- и диглицериды жирных кислот", "yellow"),
        additive(4, "E250", "нитрит натрия", "red"),
        additive(5, "E621", "глутамат натрия", "yellow", ["глутамат натрия 1-замещенный"]),
        additive(6, "E150d", "сахарный колер IV", "yellow", ["сахарный колер iv"]),
        additive(7, "E102", "тартразин", "red"),
        additive(8, "E211", "бензоат натрия", "yellow"),
        additive(9, "E160a", "каротины", "green", ["бета-каротин"]),
        additive(10, "E1105", "лизоцим", "green", allergens=["eggs"]),
        ingredient(101, "sugar", "сахар", "yellow", ["сахар-песок", "қант"]),
        ingredient(102, "palm-oil", "пальмовое масло", "yellow", ["масло пальмовое", "пальма майы"]),
        ingredient(
            103,
            "wheat-flour",
            "мука пшеничная",
            "green",
            ["пшеничная мука высшего сорта", "мука пшеничная высшего сорта"],
            ["gluten"],
        ),
        ingredient(104, "salt", "соль", "green", ["соль поваренная пищевая"]),
        ingredient(105, "water", "вода", "green", ["вода питьевая"]),
        ingredient(106, "cocoa-butter", "какао-масло", "green", ["масло какао"]),
        ingredient(107, "milk-powder", "молоко сухое", "green", ["сухое молоко"], ["milk"]),
        ingredient(108, "pork", "свинина", "green"),
    ]:
        lex.add_entry(entry, aliases)
    return lex
