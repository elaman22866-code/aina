from app.domain.analysis import analyze_text
from app.domain.lexicon import Risk


def classify_text(text, lexicon):
    return analyze_text(text, lexicon).classification


def test_all_green_product(lexicon):
    c = classify_text("вода питьевая, соль, лимонная кислота", lexicon)
    assert c.overall is Risk.GREEN
    assert c.score == 100
    assert c.counts == {"green": 3, "yellow": 0, "red": 0, "unknown": 0}
    assert c.coverage == 1.0


def test_single_red_additive_makes_product_red(lexicon):
    c = classify_text("свинина, вода, соль, фиксатор окраски: нитрит натрия", lexicon)
    assert c.overall is Risk.RED
    assert 0 <= c.score <= 39
    assert c.highlights[0] == {"kind": "additive", "id": 4, "key": "E250", "risk": "red"}


def test_yellow_product_stays_in_yellow_band(lexicon):
    c = classify_text("мука пшеничная, сахар, соль, E471", lexicon)
    assert c.overall is Risk.YELLOW
    assert 40 <= c.score <= 69


def test_many_yellows_are_capped_and_never_turn_red(lexicon):
    c = classify_text("сахар, масло пальмовое, E471, E621, E211, E150d", lexicon)
    assert c.overall is Risk.YELLOW
    # 6 жёлтых × 10 = 60, но штраф ограничен 45 → сырой 55 → 40 + 29 × 0,55
    assert c.score == 56


def test_more_reds_mean_lower_score(lexicon):
    one = classify_text("вода, E250", lexicon).score
    two = classify_text("вода, E250, E102", lexicon).score
    assert two < one


def test_yellow_ingredient_weighs_more_at_the_top(lexicon):
    top = classify_text("сахар, мука пшеничная, вода, соль", lexicon).score
    bottom = classify_text("мука пшеничная, вода, соль, лимонная кислота, сахар", lexicon).score
    assert top < bottom


def test_duplicates_counted_once(lexicon):
    c = classify_text("сахар, печенье (сахар, мука пшеничная), E330, лимонная кислота", lexicon)
    assert c.counts["yellow"] == 1
    assert c.counts["green"] == 2


def test_compound_parent_is_not_unknown(lexicon):
    c = classify_text("печенье (мука пшеничная, соль)", lexicon)
    assert c.counts["unknown"] == 0
    assert c.overall is Risk.GREEN


def test_low_coverage_without_reds_is_unknown(lexicon):
    c = classify_text("экстракт розмарина, камедь ксантановая, вода, порошок из ламинарии", lexicon)
    assert c.overall is Risk.UNKNOWN
    assert c.score is None
    assert c.coverage == 0.25


def test_low_coverage_with_red_is_still_red(lexicon):
    c = classify_text("экстракт розмарина, камедь ксантановая, порошок из ламинарии, E102", lexicon)
    assert c.overall is Risk.RED


def test_empty_text_is_unknown(lexicon):
    c = classify_text("", lexicon)
    assert c.overall is Risk.UNKNOWN and c.score is None


def test_allergens_contains_and_may_contain(lexicon):
    a = analyze_text(
        "Состав: мука пшеничная, сахар, эмульгатор: лецитин соевый. Может содержать следы орехов, кунжута, молока.",
        lexicon,
    )
    assert a.allergens_contains == ["gluten", "soy"]
    assert a.allergens_may_contain == ["tree_nuts", "sesame", "milk"]


def test_realistic_kazakh_sausage_label(lexicon):
    text = (
        "Состав: свинина, вода питьевая, соль поваренная пищевая, молоко сухое, "
        "усилитель вкуса и аромата глутамат натрия 1-замещенный, "
        "фиксатор окраски: нитрит натрия (Е250), антиокислитель: E330. "
        "Пищевая ценность в 100 г: белок 12 г, жир 25 г."
    )
    a = analyze_text(text, lexicon)
    assert a.classification.overall is Risk.RED
    assert [h["key"] for h in a.classification.highlights] == ["E250", "E621"]
    assert a.allergens_contains == ["milk"]
