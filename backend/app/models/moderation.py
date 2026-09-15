"""Домен 4: модерация пользовательских сканов."""

import uuid
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Float, ForeignKey, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, StaffRole, SubmissionStatus


class StaffUser(Base):
    __tablename__ = "staff_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(Text, unique=True)
    password_hash: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(String, default=StaffRole.MODERATOR)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class ProductSubmission(Base):
    __tablename__ = "product_submissions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    barcode: Mapped[str | None] = mapped_column(Text)
    existing_product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id"))
    proposed_name: Mapped[str | None] = mapped_column(Text)
    proposed_brand: Mapped[str | None] = mapped_column(Text)
    images: Mapped[dict] = mapped_column(JSONB, default=dict)
    ocr_text: Mapped[str] = mapped_column(Text)
    ocr_engine: Mapped[str] = mapped_column(String)
    ocr_confidence: Mapped[float | None] = mapped_column(Float)
    edited_text: Mapped[str | None] = mapped_column(Text)
    lang: Mapped[str] = mapped_column(Text, default="ru")
    parsed_preview: Mapped[dict] = mapped_column(JSONB, default=dict)
    status: Mapped[str] = mapped_column(String, default=SubmissionStatus.PENDING)
    claimed_by: Mapped[int | None] = mapped_column(ForeignKey("staff_users.id"))
    resulting_product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id"))
    reject_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    actions: Mapped[list["ModerationAction"]] = relationship(
        back_populates="submission", order_by="ModerationAction.id"
    )

    @property
    def effective_text(self) -> str:
        return self.edited_text or self.ocr_text


class ModerationAction(Base):
    __tablename__ = "moderation_actions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    submission_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("product_submissions.id", ondelete="CASCADE"))
    staff_id: Mapped[int] = mapped_column(ForeignKey("staff_users.id"))
    action: Mapped[str] = mapped_column(String)
    diff: Mapped[dict] = mapped_column(JSONB, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    submission: Mapped[ProductSubmission] = relationship(back_populates="actions")
