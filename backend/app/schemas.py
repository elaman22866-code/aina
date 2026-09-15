"""Схемы запросов API. Ответы карточек — словари из services/products.build_card."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Lang = Literal["ru", "kk", "en"]
RiskValue = Literal["green", "yellow", "red", "unknown"]


class DeviceRegisterIn(BaseModel):
    locale: Lang = "ru"


class DeviceRegisterOut(BaseModel):
    user_id: uuid.UUID
    token: str


class AnalyzeIn(BaseModel):
    text: str = Field(min_length=1, max_length=10_000)


class SubmissionIn(BaseModel):
    barcode: str | None = Field(default=None, max_length=32)
    proposed_name: str | None = Field(default=None, max_length=300)
    proposed_brand: str | None = Field(default=None, max_length=200)
    ocr_text: str = Field(min_length=1, max_length=10_000)
    ocr_engine: Literal["mlkit", "gcv"] = "mlkit"
    ocr_confidence: float | None = Field(default=None, ge=0, le=1)
    edited_text: str | None = Field(default=None, max_length=10_000)
    lang: Lang = "ru"


class ScanIn(BaseModel):
    id: uuid.UUID
    product_id: uuid.UUID | None = None
    submission_id: uuid.UUID | None = None
    mode: Literal["barcode", "ocr"]
    barcode: str | None = Field(default=None, max_length=32)
    score_seen: int | None = Field(default=None, ge=0, le=100)
    risk_seen: RiskValue | None = None
    recognition_ms: int | None = Field(default=None, ge=0, le=600_000)
    scanned_at: datetime


class ScanSyncIn(BaseModel):
    scans: list[ScanIn] = Field(max_length=500)
