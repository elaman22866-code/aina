"""Домен 3: пользователи и история. Профиль аллергий хранится только на устройстве."""

import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, LargeBinary, SmallInteger, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import AuthKind, Base, Locale


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    auth: Mapped[str] = mapped_column(String, default=AuthKind.DEVICE)
    contact_enc: Mapped[bytes | None] = mapped_column(LargeBinary)
    contact_hash: Mapped[bytes | None] = mapped_column(LargeBinary, unique=True)
    locale: Mapped[str] = mapped_column(String, default=Locale.RU)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ScanHistory(Base):
    __tablename__ = "scan_history"

    # Генерирует клиент: повторная офлайн-синхронизация того же скана не создаёт дубль.
    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id"))
    submission_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("product_submissions.id"))
    mode: Mapped[str] = mapped_column(String)
    barcode: Mapped[str | None] = mapped_column(Text)
    score_seen: Mapped[int | None] = mapped_column(SmallInteger)
    risk_seen: Mapped[str | None] = mapped_column(String)
    recognition_ms: Mapped[int | None] = mapped_column(Integer)
    scanned_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    synced_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
