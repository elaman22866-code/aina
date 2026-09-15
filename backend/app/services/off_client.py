"""Клиент Open Food Facts (API v2). Данные OFF распространяются по лицензии ODbL."""

import logging
from dataclasses import dataclass, field

import httpx

from app.config import get_settings

log = logging.getLogger(__name__)

OFF_FIELDS = ",".join(
    [
        "code",
        "lang",
        "product_name",
        "product_name_ru",
        "product_name_kk",
        "product_name_en",
        "brands",
        "quantity",
        "countries_tags",
        "ingredients_text",
        "ingredients_text_ru",
        "ingredients_text_kk",
        "ingredients_text_en",
        "image_front_url",
        "image_ingredients_url",
        "allergens_tags",
        "traces_tags",
    ]
)

# OFF хранит страны как «en:kazakhstan»; для рынка важны ЕАЭС и основные импортёры.
_COUNTRY_CODES = {
    "kazakhstan": "KZ",
    "russia": "RU",
    "kyrgyzstan": "KG",
    "uzbekistan": "UZ",
    "belarus": "BY",
    "armenia": "AM",
    "china": "CN",
    "turkey": "TR",
    "germany": "DE",
    "poland": "PL",
    "italy": "IT",
    "france": "FR",
    "united-states": "US",
    "ukraine": "UA",
}

# Предпочтение языка текста состава: для рынка Казахстана русский и казахский выше английского.
TEXT_LANG_PRIORITY = ("ru", "kk", "en")


@dataclass
class OffProduct:
    barcode: str
    name: dict[str, str]
    brand: str | None
    quantity: str | None
    countries: list[str]
    ingredients_text: str | None
    ingredients_lang: str
    image_front_url: str | None
    image_ingredients_url: str | None
    allergen_tags: list[str] = field(default_factory=list)
    trace_tags: list[str] = field(default_factory=list)


def parse_off_product(data: dict) -> OffProduct:
    names = {
        lang: data[f"product_name_{lang}"].strip()
        for lang in ("ru", "kk", "en")
        if data.get(f"product_name_{lang}", "").strip()
    }
    main_lang = data.get("lang") or "und"
    if not names and data.get("product_name"):
        names[main_lang if main_lang in ("ru", "kk", "en") else "en"] = data["product_name"].strip()

    text, text_lang = None, "und"
    for lang in TEXT_LANG_PRIORITY:
        if data.get(f"ingredients_text_{lang}", "").strip():
            text, text_lang = data[f"ingredients_text_{lang}"].strip(), lang
            break
    if text is None and data.get("ingredients_text", "").strip():
        text, text_lang = data["ingredients_text"].strip(), main_lang

    return OffProduct(
        barcode=data["code"],
        name=names,
        brand=(data.get("brands") or "").split(",")[0].strip() or None,
        quantity=data.get("quantity") or None,
        countries=[
            _COUNTRY_CODES.get(t.removeprefix("en:"), t.removeprefix("en:")) for t in data.get("countries_tags", [])
        ],
        ingredients_text=text,
        ingredients_lang=text_lang,
        image_front_url=data.get("image_front_url"),
        image_ingredients_url=data.get("image_ingredients_url"),
        allergen_tags=data.get("allergens_tags", []),
        trace_tags=data.get("traces_tags", []),
    )


class OffClient:
    def __init__(self, client: httpx.AsyncClient | None = None):
        settings = get_settings()
        self._client = client or httpx.AsyncClient(
            base_url=settings.off_base_url,
            timeout=settings.off_timeout_seconds,
            headers={"User-Agent": settings.off_user_agent},
        )

    async def get_product(self, barcode: str) -> OffProduct | None:
        """None — товара нет в OFF или OFF недоступен (сканер не должен падать из-за внешнего API)."""
        try:
            resp = await self._client.get(f"/api/v2/product/{barcode}", params={"fields": OFF_FIELDS})
        except httpx.HTTPError as exc:
            log.warning("Open Food Facts недоступен для %s: %s", barcode, exc)
            return None
        if resp.status_code == 404:
            return None
        if resp.status_code != 200:
            log.warning("Open Food Facts вернул %s для %s", resp.status_code, barcode)
            return None
        payload = resp.json()
        if payload.get("status") != 1 or "product" not in payload:
            return None
        product = payload["product"]
        product.setdefault("code", barcode)
        return parse_off_product(product)

    async def aclose(self) -> None:
        await self._client.aclose()
