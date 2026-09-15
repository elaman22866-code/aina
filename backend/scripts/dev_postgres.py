"""Локальный PostgreSQL без Docker и установки — для разработки и тестов на своей машине.

    uv run --group devdb python scripts/dev_postgres.py          # запустить и вывести URL
    uv run --group devdb python scripts/dev_postgres.py --stop   # остановить

Использует пакет pgserver (бинарники PostgreSQL в Python-колесе). Данные — в backend/.devdb.
Для production нужен обычный PostgreSQL 15+ с расширением pg_trgm.
"""

import argparse
import asyncio
import subprocess
import sys
import time
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND / ".devdb"
ENV_FILE = BACKEND / ".env"


async def ensure_database(uri: str) -> None:
    import asyncpg

    conn = await asyncpg.connect(uri)
    try:
        if not await conn.fetchval("SELECT 1 FROM pg_database WHERE datname = 'sostav'"):
            await conn.execute("CREATE DATABASE sostav")
        has_trgm = await conn.fetchval("SELECT 1 FROM pg_available_extensions WHERE name = 'pg_trgm'")
        if not has_trgm:
            print("Внимание: в этой сборке нет pg_trgm — поиск будет работать по подстроке, без нечёткого совпадения")
    finally:
        await conn.close()


def write_env(url: str) -> None:
    lines = ENV_FILE.read_text(encoding="utf-8").splitlines() if ENV_FILE.exists() else []
    lines = [line for line in lines if not line.startswith("SOSTAV_DATABASE_URL=")]
    lines.insert(0, f"SOSTAV_DATABASE_URL={url}")
    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--stop", action="store_true")
    args = parser.parse_args()

    import pgserver

    if args.stop:
        pg_ctl = Path(pgserver.__file__).parent / "pginstall" / "bin" / "pg_ctl"
        subprocess.run([str(pg_ctl), "-D", str(DATA_DIR / "pgdata"), "stop"], check=False)
        return

    # После некорректной остановки (перезагрузка, закрытый терминал) PostgreSQL сначала
    # восстанавливается по WAL — это до минуты, pgserver в это время ещё не видит статус ready.
    for attempt in range(12):
        try:
            server = pgserver.get_server(DATA_DIR, cleanup_mode=None)  # процесс переживает скрипт
            break
        except AssertionError:
            if attempt == 11:
                sys.exit("PostgreSQL не перешёл в состояние ready — смотрите backend/.devdb/log")
            print("PostgreSQL восстанавливается после некорректной остановки, ждём…")
            time.sleep(5)
    uri = server.get_uri()  # postgresql://postgres:@127.0.0.1:PORT/postgres
    asyncio.run(ensure_database(uri))
    url = uri.replace("postgresql://", "postgresql+asyncpg://").rsplit("/", 1)[0] + "/sostav"
    write_env(url)
    print(f"PostgreSQL запущен: {url}")
    print("URL записан в backend/.env (SOSTAV_DATABASE_URL)")


if __name__ == "__main__":
    main()
