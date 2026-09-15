"""Распознавание аллергенов по словам в тексте ингредиента.

Словарь даёт аллерген только для записи целиком, но источник часто виден лишь в уточнении:
«лецитин соевый» → E322 (без аллергена) + соя; «белок пшеничный» → глютен.
Паттерны работают по нормализованному тексту (нижний регистр, ё→е) на ru/kk/en.
Ложное срабатывание здесь безопаснее пропуска: лишнее предупреждение лучше пропущенного.
"""

import re

# код: (что ищем, что исключает совпадение)
_PATTERNS: dict[str, tuple[str, str | None]] = {
    "gluten": (
        r"пшени|ржан|\bрож[ьи]\b|ячмен|\bовс|солод|глютен|клейковин|\bманн|спельт|полб|бидай|арпа|сұлы"
        r"|wheat|barley|\brye\b|\boats?\b|malt|gluten|spelt",
        r"гречн|безглютен|gluten[- ]free",
    ),
    "milk": (
        r"молок|молоч|сливк|сливоч|сыворот|казеин|лактоз|\bсыр(?:\b|н|а\b|ом\b)|творог|сметан|йогурт|кефир"
        r"|\bсүт|кілегей|ірімшік|сарысу|milk|lactose|cream|butter|cheese|whey|casein|yogh?urt",
        r"кислот|лактат|кокос|соев|миндал|рисов|овсян|coconut|peanut butter|cocoa butter|shea|lactic",
    ),
    "lactose": (r"лактоз|молочн\w* сахар|lactose", None),
    "eggs": (r"яйц|яич|меланж|желток|жұмыртқа|лизоцим|\beggs?\b|lysozyme", None),
    "soy": (r"\bсоев|\bсоя\b|\bсои\b|\bсою\b|тофу|\bsoy|soja", None),
    "peanuts": (r"арахис|жержаңғақ|peanut", None),
    "tree_nuts": (
        r"\bорех|фундук|миндал|кешью|фисташ|пекан|макадами|жаңғақ|бадам"
        r"|\bnuts?\b|hazelnut|almond|cashew|pistachio|walnut|pecan|macadamia",
        r"мускат|кокос|nutmeg|coconut",
    ),
    "sesame": (r"кунжут|күнжіт|тахин|sesame|tahini", None),
    "mustard": (r"горчиц|қыша|mustard", None),
    "celery": (r"сельдере|балдыркөк|celery|celeriac", None),
    "fish": (r"\bрыб|балық|анчоус|тунец|лосос|сельд|скумбри|\bfish|anchov|tuna|salmon", None),
    "crustaceans": (
        r"креветк|краб|омар|лобстер|лангуст|ракообразн|шаянтәрізді|shrimp|prawn|crab|lobster|crustacean",
        None,
    ),
    "molluscs": (r"кальмар|мид[ийя]|устриц|осьминог|моллюск|squid|mussel|oyster|octopus|mollus", None),
    "lupin": (r"люпин|lupin", None),
    "sulphites": (r"сульфит|диоксид\w* серы|сернист|sulphite|sulfite|sulphur dioxide|sulfur dioxide", None),
}

# Аллергены, которые словарь приписывает самой добавке, а не слову в тексте.
ADDITIVE_ALLERGENS: dict[str, list[str]] = {
    "E1105": ["eggs"],
    **{code: ["sulphites"] for code in ("E220", "E221", "E222", "E223", "E224", "E225", "E226", "E227", "E228")},
}

_COMPILED = {
    code: (re.compile(include), re.compile(exclude) if exclude else None)
    for code, (include, exclude) in _PATTERNS.items()
}


def allergens_in_text(normalized: str) -> list[str]:
    found = []
    for code, (include, exclude) in _COMPILED.items():
        if include.search(normalized) and not (exclude and exclude.search(normalized)):
            found.append(code)
    return found
