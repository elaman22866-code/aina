"""Стартовая загрузка продуктов из Open Food Facts.

    uv run python scripts/import_off.py --country kazakhstan --max-pages 50
    uv run python scripts/import_off.py --country russia --max-pages 20   # популярные товары, продающиеся и в КЗ

Товары берутся по убыванию числа сканов (самые встречающиеся — первыми). Уже загруженные
штрихкоды пропускаются. OFF ограничивает поисковый API ~10 запросами в минуту, поэтому между
страницами пауза.
"""

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx  # noqa: E402
from sqlalchemy import select  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import Product  # noqa: E402
from app.services.lexicon_store import LexiconStore  # noqa: E402
from app.services.off_client import OFF_FIELDS, parse_off_product  # noqa: E402
from app.services.products import import_off_product, normalize_barcode  # noqa: E402

PAGE_SIZE = 100
PAUSE_SECONDS = 7


async def run(country: str, max_pages: int, require_ingredients: bool) -> None:
    settings = get_settings()
    store = LexiconStore()
    imported = skipped = 0
    async with httpx.AsyncClient(
        base_url=settings.off_base_url, timeout=60, headers={"User-Agent": settings.off_user_agent}
    ) as client:
        for page in range(1, max_pages + 1):
            resp = await client.get(
                "/api/v2/search",
                params={
                    "countries_tags_en": country,
                    "fields": OFF_FIELDS,
                    "page": page,
                    "page_size": PAGE_SIZE,
                    "sort_by": "unique_scans_n",
                },
            )
            resp.raise_for_status()
            products = resp.json().get("products", [])
            if not products:
                break

            async with SessionLocal() as session:
                lexicon = await store.get(session)
                for data in products:
                    barcode = normalize_barcode(data.get("code", ""))
                    if barcode is None:
                        skipped += 1
                        continue
                    data["code"] = barcode
                    off = parse_off_product(data)
                    if (require_ingredients and not off.ingredients_text) or not (off.name or off.ingredients_text):
                        skipped += 1
                        continue
                    if await session.scalar(select(Product.id).where(Product.barcode == barcode)):
                        skipped += 1
                        continue
                    await import_off_product(session, off, lexicon, store.version_id)
                    imported += 1
                await session.commit()

            print(f"Страница {page}: загружено всего {imported}, пропущено {skipped}")
            await asyncio.sleep(PAUSE_SECONDS)
    print(f"Готово: {imported} продуктов из OFF ({country})")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--country", default="kazakhstan", help="тег страны OFF: kazakhstan, russia, kyrgyzstan…")
    parser.add_argument("--max-pages", type=int, default=50)
    parser.add_argument("--with-ingredients-only", action="store_true", help="пропускать товары без состава")
    args = parser.parse_args()
    asyncio.run(run(args.country, args.max_pages, args.with_ingredients_only))


if __name__ == "__main__":
    main()
