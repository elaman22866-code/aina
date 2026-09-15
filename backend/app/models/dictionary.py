"""Домен 1: словарь добавок и ингредиентов — источник истины для цвета."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import ARRAY, BigInteger, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import AliasSource, Base, DictionaryStatus, RegulationStatus, ReviewStatus


class DictionaryVersion(Base):
    __tablename__ = "dictionary_versions"

    id: Mapped[int] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(Text, unique=True)
    status: Mapped[str] = mapped_column(String, default=DictionaryStatus.DRAFT)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    changelog: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class DataSource(Base):
    __tablename__ = "data_sources"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[str] = mapped_column(Text)
    url: Mapped[str | None] = mapped_column(Text)
    license: Mapped[str | None] = mapped_column(Text)
    retrieved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Additive(Base):
    __tablename__ = "additives"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(Text, unique=True)
    code_num: Mapped[int] = mapped_column(Integer)
    name: Mapped[dict] = mapped_column(JSONB)
    functional_classes: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    risk: Mapped[str] = mapped_column(String, default="unknown")
    rationale: Mapped[dict] = mapped_column(JSONB, default=dict)
    iarc_group: Mapped[str | None] = mapped_column(Text)
    efsa_adi_mg_kg: Mapped[Decimal | None] = mapped_column(Numeric)
    review_status: Mapped[str] = mapped_column(String, default=ReviewStatus.AUTO)
    conflict_notes: Mapped[str | None] = mapped_column(Text)
    version_id: Mapped[int | None] = mapped_column(ForeignKey("dictionary_versions.id"))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    regulations: Mapped[list["AdditiveRegulation"]] = relationship(back_populates="additive")


class AdditiveSourceFact(Base):
    __tablename__ = "additive_source_facts"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    additive_id: Mapped[int] = mapped_column(ForeignKey("additives.id", ondelete="CASCADE"))
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id"))
    fact: Mapped[str] = mapped_column(Text)
    value: Mapped[dict | list | str | float | None] = mapped_column(JSONB)
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AdditiveRegulation(Base):
    __tablename__ = "additive_regulations"

    additive_id: Mapped[int] = mapped_column(ForeignKey("additives.id", ondelete="CASCADE"), primary_key=True)
    jurisdiction: Mapped[str] = mapped_column(Text, primary_key=True)
    status: Mapped[str] = mapped_column(String, default=RegulationStatus.ALLOWED)
    note: Mapped[dict] = mapped_column(JSONB, default=dict)
    source_id: Mapped[int | None] = mapped_column(ForeignKey("data_sources.id"))

    additive: Mapped[Additive] = relationship(back_populates="regulations")


class Ingredient(Base):
    __tablename__ = "ingredients"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(Text, unique=True)
    off_taxonomy_id: Mapped[str | None] = mapped_column(Text, unique=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id"))
    name: Mapped[dict] = mapped_column(JSONB)
    risk: Mapped[str] = mapped_column(String, default="unknown")
    rationale: Mapped[dict] = mapped_column(JSONB, default=dict)
    version_id: Mapped[int | None] = mapped_column(ForeignKey("dictionary_versions.id"))


class IngredientAlias(Base):
    __tablename__ = "ingredient_aliases"

    id: Mapped[int] = mapped_column(primary_key=True)
    alias: Mapped[str] = mapped_column(Text)
    lang: Mapped[str] = mapped_column(Text)
    additive_id: Mapped[int | None] = mapped_column(ForeignKey("additives.id", ondelete="CASCADE"))
    ingredient_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id", ondelete="CASCADE"))
    source: Mapped[str] = mapped_column(String, default=AliasSource.OFF)


class Allergen(Base):
    __tablename__ = "allergens"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(Text, unique=True)
    name: Mapped[dict] = mapped_column(JSONB)
    off_tag: Mapped[str | None] = mapped_column(Text)


class IngredientAllergen(Base):
    __tablename__ = "ingredient_allergens"

    id: Mapped[int] = mapped_column(primary_key=True)
    allergen_id: Mapped[int] = mapped_column(ForeignKey("allergens.id", ondelete="CASCADE"))
    additive_id: Mapped[int | None] = mapped_column(ForeignKey("additives.id", ondelete="CASCADE"))
    ingredient_id: Mapped[int | None] = mapped_column(ForeignKey("ingredients.id", ondelete="CASCADE"))
