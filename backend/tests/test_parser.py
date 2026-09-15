from app.domain.parser import parse_ingredients, split_top_level


def names(result):
    return [i.name for i in result.ingredients]


def test_simple_list_strips_prefix_and_trailing_period():
    r = parse_ingredients("Состав: вода, сахар, соль.")
    assert names(r) == ["вода", "сахар", "соль"]
    assert [i.position for i in r.ingredients] == [0, 1, 2]


def test_kazakh_prefix():
    r = parse_ingredients("Құрамы: су, қант, тұз")
    assert names(r) == ["су", "қант", "тұз"]


def test_nested_ingredients():
    r = parse_ingredients(
        "Состав: печенье (мука пшеничная, сахар, масло пальмовое), "
        "глазурь (сахар, какао-масло, эмульгатор: лецитин соевый)"
    )
    cookie, glaze = r.ingredients
    assert cookie.name == "печенье"
    assert [c.name for c in cookie.children] == ["мука пшеничная", "сахар", "масло пальмовое"]
    assert [c.name for c in glaze.children] == ["сахар", "какао-масло", "лецитин соевый"]
    assert glaze.children[2].function_label == "эмульгатор"


def test_percent_in_parentheses_and_inline():
    r = parse_ingredients("свинина (45%), мука пшеничная 12,5 %, молоко сухое не менее 3%")
    assert [i.percent for i in r.ingredients] == [45.0, 12.5, 3.0]
    assert names(r) == ["свинина", "мука пшеничная", "молоко сухое"]


def test_function_label_group_with_e_codes():
    r = parse_ingredients("соль, консерванты: E211, E202, ароматизатор")
    assert [(i.name or i.e_codes[0], i.function_label) for i in r.ingredients] == [
        ("соль", None),
        ("E211", "консерванты"),
        ("E202", "консерванты"),
        ("ароматизатор", None),  # не Е-код — групповая метка не переносится
    ]


def test_conjunction_inside_label_group():
    r = parse_ingredients("регуляторы кислотности: лимонная кислота и цитрат натрия, соль")
    assert names(r) == ["лимонная кислота", "цитрат натрия", "соль"]
    assert r.ingredients[1].function_label == "регуляторы кислотности"


def test_e_code_in_parentheses_becomes_item_code():
    r = parse_ingredients("краситель сахарный колер IV (Е150d)")
    item = r.ingredients[0]
    assert item.name == "краситель сахарный колер iv"
    assert item.e_codes == ["E150d"]


def test_name_in_parentheses_after_e_code():
    item = parse_ingredients("E330 (лимонная кислота)").ingredients[0]
    assert item.e_codes == ["E330"]
    assert item.name == "лимонная кислота"


def test_single_word_in_parentheses_is_qualifier():
    item = parse_ingredients("жир растительный (пальмовый)").ingredients[0]
    assert item.name == "жир растительный"
    assert item.qualifier == "пальмовый"
    assert item.children == []


def test_may_contain_is_extracted_separately():
    r = parse_ingredients("Состав: сахар, какао. Может содержать следы орехов, кунжута.")
    assert names(r) == ["сахар", "какао"]
    assert r.may_contain == ["орехов", "кунжута"]


def test_stops_at_nutrition_and_storage_info():
    r = parse_ingredients("сахар, вода. Пищевая ценность в 100 г: белки 0 г. Хранить при температуре до +25°C")
    assert names(r) == ["сахар", "вода"]


def test_ocr_line_breaks_and_hyphenation():
    r = parse_ingredients("мука пшенич-\nная, са-\nхар,\nсоль")
    assert names(r) == ["мука пшеничная", "сахар", "соль"]


def test_unclosed_parenthesis_does_not_break_parsing():
    r = parse_ingredients("шоколад (сахар, какао-масса, соль")
    assert r.ingredients[0].name == "шоколад"
    assert [c.name for c in r.ingredients[0].children] == ["сахар", "какао-масса", "соль"]


def test_semicolon_separator_and_empty_items():
    assert names(parse_ingredients("вода;; сахар ,  , соль")) == ["вода", "сахар", "соль"]


def test_empty_text():
    r = parse_ingredients("")
    assert r.ingredients == [] and r.may_contain == []


def test_split_top_level_respects_brackets():
    assert split_top_level("a (b, c), d [e; f]; g") == ["a (b, c)", "d [e; f]", "g"]
