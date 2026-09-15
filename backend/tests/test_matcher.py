from app.domain.matcher import MatchMethod, match_ingredient
from app.domain.parser import parse_ingredients


def match_first(text, lexicon):
    return match_ingredient(parse_ingredients(text).ingredients[0], lexicon)


def test_e_code_wins_over_name(lexicon):
    m = match_first("краситель сахарный колер IV (Е150d)", lexicon)
    assert m.entry.key == "E150d"
    assert m.method is MatchMethod.E_CODE


def test_sub_variant_falls_back_to_parent_code(lexicon):
    m = match_first("E160a(ii)", lexicon)
    assert m.entry.key == "E160a"


def test_alias_exact(lexicon):
    m = match_first("глутамат натрия", lexicon)
    assert (m.entry.key, m.method) == ("E621", MatchMethod.ALIAS)


def test_alias_word_order_independent(lexicon):
    assert match_first("масло пальмовое", lexicon).entry.key == "palm-oil"
    assert match_first("пальмовое масло", lexicon).entry.key == "palm-oil"


def test_kazakh_alias(lexicon):
    assert match_first("қант", lexicon).entry.key == "sugar"


def test_qualifier_used_for_matching(lexicon):
    m = match_first("эмульгатор (лецитин)", lexicon)
    assert m.entry.key == "E322"


def test_fuzzy_match_for_ocr_typos(lexicon):
    m = match_first("глугамат натрия", lexicon)
    assert m.entry.key == "E621"
    assert m.method is MatchMethod.FUZZY
    assert 0.6 <= m.score < 1


def test_short_tokens_are_not_fuzzy_matched(lexicon):
    # «соя» не должна нечётко совпасть с «соль»
    assert not match_first("соя", lexicon).matched


def test_unknown_ingredient(lexicon):
    m = match_first("экстракт розмарина", lexicon)
    assert m.entry is None and m.method is MatchMethod.NONE


def test_unknown_e_code_without_name_is_unmatched(lexicon):
    assert not match_first("E999", lexicon).matched
