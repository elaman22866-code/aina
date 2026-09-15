import pytest

from app.domain.allergens import allergens_in_text


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("лецитин соевый", ["soy"]),
        ("белок пшеничный", ["gluten"]),
        ("экстракт ячменного солода", ["gluten"]),
        ("масло сливочное", ["milk"]),
        ("сыворотка молочная сухая", ["milk"]),
        ("молочный сахар", ["milk", "lactose"]),
        ("меланж яичный", ["eggs"]),
        ("ядро фундука", ["tree_nuts"]),
        ("паста кунжутная", ["sesame"]),
        ("сүт", ["milk"]),
        ("бидай ұны", ["gluten"]),
        ("skimmed milk powder", ["milk"]),
        ("диоксида серы", ["sulphites"]),
    ],
)
def test_detects_allergen_by_word_stem(text, expected):
    assert allergens_in_text(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "молочная кислота",  # E270, не молочный продукт
        "кокосовое молоко",
        "мускатный орех",
        "гречневая мука",
        "какао-масло",
        "cocoa butter",
        "сырокопченая",
        "сахар",
    ],
)
def test_no_false_positives(text):
    assert allergens_in_text(text) == []
