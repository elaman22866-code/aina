"""Создание учётной записи модератора или администратора веб-админки.

uv run python scripts/create_staff.py moderator@example.com --role admin
"""

import argparse
import asyncio
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.models import StaffUser  # noqa: E402
from app.services.auth import hash_password  # noqa: E402

MIN_PASSWORD_LENGTH = 12


async def create(email: str, role: str, password: str) -> None:
    async with SessionLocal() as session:
        staff = await session.scalar(select(StaffUser).where(StaffUser.email == email))
        if staff is None:
            staff = StaffUser(email=email, role=role, password_hash=hash_password(password))
            session.add(staff)
            action = "Создан"
        else:
            staff.password_hash = hash_password(password)
            staff.role = role
            staff.is_active = True
            action = "Обновлён"
        await session.commit()
        print(f"{action} {role}: {email}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("email")
    parser.add_argument("--role", choices=["moderator", "admin"], default="moderator")
    args = parser.parse_args()
    password = getpass.getpass("Пароль: ")
    if len(password) < MIN_PASSWORD_LENGTH:
        sys.exit(f"Пароль должен быть не короче {MIN_PASSWORD_LENGTH} символов")
    if password != getpass.getpass("Повторите пароль: "):
        sys.exit("Пароли не совпадают")
    asyncio.run(create(args.email.strip().lower(), args.role, password))


if __name__ == "__main__":
    main()
