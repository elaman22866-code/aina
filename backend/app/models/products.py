"""Домен 2: продукты. Три слоя — сырой текст, разобранные токены, закэшированная оценка."""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    ARRAY,
    BigInteger,
    Boolean,
    Computed,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    SmallInteger,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, ProductStatus, TimestampMixin

SEARCH_TEXT_SQL = (
    "lower(coalesce(name->>'ru', '') || ' ' || coalesce(name->>'kk', '') || ' ' "
    "|| coalesce(name->>'en', '') || ' ' || coalesce(brand, ''))"
)


class Product(TimestampMixin, Base):
    __tablename__ = "products"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    barcode: Mapped[str | None] = mapped_column(Text, unique=True)
    name: Mapped[dict] = mapped_column(JSONB, default=dict)
    brand: Mapped[str | None] = mapped_column(Text)
    quantity: Mapped[str | None] = mapped_column(Text)
    countries: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    source: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String, default=ProductStatus.ACTIVE)
    merged_into_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id"))
    off_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    search_text: Mapped[str] = mapped_column(Text, Computed(SEARCH_TEXT_SQL, persisted=True))

    images: Mapped[list["ProductImage"]] = relationship(back_populates="product")
    texts: Mapped[list["ProductIngredientText"]] = relationship(back_populates="product")
    classification: Mapped["ProductClassification | None"] = relationship(back_populates="product", uselist=False)
    allergens: Mapped[list["ProductAllergen"]] = relationship(back_populates="product")


class ProductImage(Base):
    __tablename__ = "product_images"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String)
    url: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    product: Mapped[Product] = relationship(back_populates="images")


class ProductIngredientText(Base):
    __tablename__ = "product_ingredient_texts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"))
    lang: Mapped[str] = mapped_column(Text, default="und")
    raw_text: Mapped[str] = mapped_column(Text)
    origin: Mapped[str] = mapped_column(String)
    ocr_confidence: Mapped[float | None] = mapped_column(Float)
    image_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("product_images.id"))
    submission_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("product_submissions.id"))
    is_primary: Mapped[bool] = mapped_column(Boolean, default=False)
    parser_version: Mapped[int | None] = mapped_column(Integer)
    parsed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    product: Mapped[Product] = relationship(back_populates="texts")
    ingredients: Mapped[list["ProductIngredient"]] = relationship(
        back_populates="text",
        cascade="all, delete-orphan",
        order_by="ProductIngredient.id",
    )


class ProductIngredient(Base):
    __tablename__ = "product_ingredients"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    text_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("product_ingredient_texts.id", ondelete="CASCADE"))
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("product_ingredients.id", ondelete="CASCADE"))
    position: Mapped[int] = mapped_column(SmallInteger)
    raw_token: Mapped[str] = mapped_column(Text)
    normalized_token: Mapped[str] = mapped_column(Text)
    function_label: Mapped[str | None] = mapped_column(Text)
    percent: Mapped[Decimal | None] = mapped_column(Numeric)
    e_codes: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    additive_id: Mapped[int | None] = mapped_column(ForeignKey("additives.id"))
    ingredient_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id"))
    match_method: Mapped[str] = mapped_column(String, default="none")
    match_score: Mapped[float | None] = mapped_column(Float)

    text: Mapped[ProductIngredientText] = relationship(back_populates="ingredients")


class ProductAllergen(Base):
    __tablename__ = "product_allergens"

    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    allergen_id: Mapped[int] = mapped_column(ForeignKey("allergens.id"), primary_key=True)
    presence: Mapped[str] = mapped_column(String, primary_key=True)
    origin: Mapped[str] = mapped_column(String)

    product: Mapped[Product] = relationship(back_populates="allergens")


class ProductClassification(Base):
    __tablename__ = "product_classifications"

    product_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), primary_key=True)
    version_id: Mapped[int | None] = mapped_column(ForeignKey("dictionary_versions.id"))
    parser_version: Mapped[int] = mapped_column(Integer)
    score: Mapped[int | None] = mapped_column(SmallInteger)
    overall: Mapped[str] = mapped_column(String)
    counts: Mapped[dict] = mapped_column(JSONB)
    coverage: Mapped[float] = mapped_column(Float)
    highlights: Mapped[list] = mapped_column(JSONB, default=list)
    computed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    product: Mapped[Product] = relationship(back_populates="classification")
