"""Пересчёт продуктов, посчитанных по устаревшей версии словаря или парсера.

    uv run python scripts/recalculate.py

Обычно запускается автоматически из load_dictionary.py; вручную — после смены PARSER_VERSION.
"""

import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.db import SessionLocal  # noqa: E402
from app.services.lexicon_store import LexiconStore  # noqa: E402
from app.services.recalculate import recalculate_stale  # noqa: E402


async def main() -> None:
    async with SessionLocal() as session:
        total = await recalculate_stale(session, LexiconStore())
    print(f"Пересчитано продуктов: {total}")


if __name__ == "__main__":
    asyncio.run(main())
