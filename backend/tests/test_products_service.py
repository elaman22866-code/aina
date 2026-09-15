import pytest

from app.services.off_client import parse_off_product
from app.services.products import normalize_barcode


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("4870204391510", "4870204391510"),  # EAN-13, префикс Казахстана 487
        ("  4870204391510 ", "4870204391510"),
        ("036000291452", "0036000291452"),  # UPC-A → EAN-13
        ("96385074", "96385074"),  # EAN-8
        ("04870204391510", "4870204391510"),  # GTIN-14 с ведущим нулём
    ],
)
def test_normalize_barcode_valid(raw, expected):
    assert normalize_barcode(raw) == expected


@pytest.mark.parametrize("raw", ["4870204391511", "12345", "", "abc", "48702043915101234"])
def test_normalize_barcode_invalid(raw):
    assert normalize_barcode(raw) is None


def test_parse_off_product_prefers_russian_text_and_maps_countries():
    p = parse_off_product(
        {
            "code": "4870204391510",
            "lang": "kk",
            "product_name_ru": "Молоко 3,2%",
            "product_name_kk": "Сүт 3,2%",
            "brands": "Food Master, FoodMaster",
            "countries_tags": ["en:kazakhstan", "en:mongolia"],
            "ingredients_text_kk": "сүт",
            "ingredients_text_ru": "молоко нормализованное",
            "allergens_tags": ["en:milk"],
        }
    )
    assert p.name == {"ru": "Молоко 3,2%", "kk": "Сүт 3,2%"}
    assert p.brand == "Food Master"
    assert p.countries == ["KZ", "mongolia"]
    assert (p.ingredients_text, p.ingredients_lang) == ("молоко нормализованное", "ru")
    assert p.allergen_tags == ["en:milk"]


def test_parse_off_product_falls_back_to_generic_fields():
    p = parse_off_product({"code": "1", "lang": "fr", "product_name": "Biscuits", "ingredients_text": "farine"})
    assert p.name == {"en": "Biscuits"}
    assert (p.ingredients_text, p.ingredients_lang) == ("farine", "fr")
