import pytest

from app.domain.normalize import find_e_codes, fix_lookalikes, normalize_text, word_bag_key


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("E330", ["E330"]),
        ("Е330", ["E330"]),  # кириллическая Е
        ("е-330", ["E330"]),
        ("E 471", ["E471"]),
        ("E150d", ["E150d"]),
        ("Е150с", ["E150c"]),  # кириллическая с в суффиксе
        ("E160a(ii)", ["E160a(ii)"]),
        ("Е33О", ["E330"]),  # OCR: буква О вместо нуля
        ("E1105", ["E1105"]),
        ("E450iii", ["E450(iii)"]),  # форма из таксономии Open Food Facts
        ("e160aii", ["E160a(ii)"]),
        ("E161h", ["E161h"]),
        ("E160A (II)", ["E160a(ii)"]),
        ("E14xx", []),  # групповое обозначение, не код
        ("E322, E476 и Е471", ["E322", "E476", "E471"]),
        ("E330, E330", ["E330"]),
    ],
)
def test_find_e_codes(text, expected):
    assert find_e_codes(text) == expected


@pytest.mark.parametrize(
    "text",
    [
        "E99",  # вне диапазона
        "E2000",
        "витамин E",
        "ТЕ330",  # часть слова
        "сахар 330 г",
    ],
)
def test_find_e_codes_rejects_non_codes(text):
    assert find_e_codes(text) == []


def test_normalize_text():
    assert normalize_text("  Молоко   ЦЕЛЬНОЕ, ") == "молоко цельное"
    assert normalize_text("Свёкла") == "свекла"
    assert normalize_text("Қант") == "қант"  # казахские буквы сохраняются


def test_word_bag_key_ignores_order():
    assert word_bag_key("масло пальмовое") == word_bag_key("Пальмовое масло")


@pytest.mark.parametrize(
    ("broken", "fixed"),
    [
        ("Cахар", "Сахар"),  # латинская C
        ("peгулятор", "регулятор"),
        ("mолоко", "молоко"),
        ("arент", "агент"),
        ("nшеничная", "пшеничная"),
        ("CОСТАВ", "СОСТАВ"),
        ("өсiмдiк", "өсімдік"),  # латинская i в казахском слове
    ],
)
def test_fix_lookalikes(broken, fixed):
    assert fix_lookalikes(broken) == fixed
    assert normalize_text(broken) == normalize_text(fixed)


@pytest.mark.parametrize(
    "text",
    ["sugar, cocoa", "E330, Е471, E160a(ii), E150d", "cоcoa", "thermоphilus", "Omega-3 и витамин B12", "өсімдік майы"],
)
def test_fix_lookalikes_keeps_other_words(text):
    assert fix_lookalikes(text) == text
