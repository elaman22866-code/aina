from datetime import datetime
from enum import StrEnum

from sqlalchemy import DateTime, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


# Перечисления хранятся как text + CHECK (см. миграцию 0001): в отличие от PG ENUM,
# значение можно убрать или переименовать обычной миграцией.


class DictionaryStatus(StrEnum):
    DRAFT = "draft"
    CURRENT = "current"
    ARCHIVED = "archived"


class ReviewStatus(StrEnum):
    AUTO = "auto"
    NEEDS_REVIEW = "needs_review"
    APPROVED = "approved"


class RegulationStatus(StrEnum):
    ALLOWED = "allowed"
    RESTRICTED = "restricted"
    WARNING_LABEL = "warning_label"
    BANNED = "banned"


class AliasSource(StrEnum):
    OFF = "off"
    MANUAL = "manual"
    MODERATOR = "moderator"


class ProductSource(StrEnum):
    OFF = "off"
    SUBMISSION = "submission"
    MANUAL = "manual"


class ProductStatus(StrEnum):
    ACTIVE = "active"
    HIDDEN = "hidden"
    MERGED = "merged"


class ImageKind(StrEnum):
    FRONT = "front"
    INGREDIENTS = "ingredients"
    NUTRITION = "nutrition"


class MediaSource(StrEnum):
    OFF = "off"
    USER = "user"
    MODERATOR = "moderator"


class TextOrigin(StrEnum):
    OFF = "off"
    OCR_MLKIT = "ocr_mlkit"
    OCR_GCV = "ocr_gcv"
    MODERATOR = "moderator"
    MANUAL = "manual"


class AllergenPresence(StrEnum):
    CONTAINS = "contains"
    MAY_CONTAIN = "may_contain"


class AllergenOrigin(StrEnum):
    DERIVED = "derived"
    OFF = "off"
    MODERATOR = "moderator"


class AuthKind(StrEnum):
    DEVICE = "device"
    PHONE = "phone"
    EMAIL = "email"


class Locale(StrEnum):
    RU = "ru"
    KK = "kk"
    EN = "en"


class ScanMode(StrEnum):
    BARCODE = "barcode"
    OCR = "ocr"


class OcrEngine(StrEnum):
    MLKIT = "mlkit"
    GCV = "gcv"


class SubmissionStatus(StrEnum):
    PENDING = "pending"
    IN_REVIEW = "in_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    DUPLICATE = "duplicate"


class ModerationActionKind(StrEnum):
    CLAIM = "claim"
    EDIT = "edit"
    APPROVE = "approve"
    REJECT = "reject"
    MERGE = "merge"


class StaffRole(StrEnum):
    MODERATOR = "moderator"
    ADMIN = "admin"
