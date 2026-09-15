"""Анонимные токены устройств и пароли сотрудников."""

import uuid

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from itsdangerous import BadSignature, URLSafeSerializer

from app.config import get_settings

_hasher = PasswordHasher()


def _serializer(salt: str) -> URLSafeSerializer:
    return URLSafeSerializer(get_settings().secret_key, salt=salt)


def issue_device_token(user_id: uuid.UUID) -> str:
    return _serializer("device").dumps(str(user_id))


def read_device_token(token: str) -> uuid.UUID | None:
    try:
        return uuid.UUID(_serializer("device").loads(token))
    except (BadSignature, ValueError):
        return None


def issue_staff_session(staff_id: int) -> str:
    return _serializer("staff").dumps(staff_id)


def read_staff_session(value: str) -> int | None:
    try:
        return int(_serializer("staff").loads(value))
    except (BadSignature, ValueError, TypeError):
        return None


def issue_csrf_token(staff_id: int) -> str:
    """Токен для форм админки. Отдельная соль: по нему нельзя восстановить cookie сессии."""
    return _serializer("csrf").dumps(staff_id)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False
