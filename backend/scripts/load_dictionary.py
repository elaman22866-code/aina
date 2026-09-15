"""Загрузка словаря (аллергены, ингредиенты, Е-добавки) в PostgreSQL и публикация версии.

    uv run python scripts/load_dictionary.py                    # версия = дата и время
    uv run python scripts/load_dictionary.py --version 2026.09.1 --changelog "Первая загрузка"

Решения модераторов не затираются: если добавка уже подтверждена вручную (approved),
а автоматическая оценка изменилась, риск остаётся ручным, а добавка снова уходит на проверку.
После публикации пересчитываются все продукты, посчитанные по старой версии.
"""

import argparse
import asyncio
import json
import sys
from datetime import UTC, datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from sqlalchemy import delete, select, update  # noqa: E402
from sqlalchemy.dialects.postgresql import insert  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.domain.normalize import normalize_text  # noqa: E402
from app.models import (  # noqa: E402
    Additive,
    AdditiveRegulation,
    AdditiveSourceFact,
    Allergen,
    DataSource,
    DictionaryVersion,
    Ingredient,
    IngredientAlias,
    IngredientAllergen,
)
from app.models.base import DictionaryStatus, ReviewStatus  # noqa: E402
from app.services.lexicon_store import LexiconStore  # noqa: E402
from app.services.recalculate import recalculate_stale  # noqa: E402

DATA = BACKEND / "data"

DATA_SOURCES = {
    "off_additives": (
        "Open Food Facts — таксономия добавок",
        "https://static.openfoodfacts.org/data/taxonomies/additives.json",
        "ODbL 1.0",
    ),
    "off_efsa": ("EFSA (через таксономию Open Food Facts)", "https://www.efsa.europa.eu/", "ODbL 1.0 (OFF)"),
    "off_anses": ("ANSES — добавки, требующие внимания (через OFF)", "https://www.anses.fr/", "ODbL 1.0 (OFF)"),
    "iarc": (
        "IARC Monographs — List of Classifications",
        "https://monographs.iarc.who.int/list-of-classifications/",
        None,
    ),
    "eu_1333_2008": ("Регламент (ЕС) 1333/2008", "https://eur-lex.europa.eu/eli/reg/2008/1333/oj", None),
    "eu_2022_63": ("Регламент (ЕС) 2022/63 (E171)", "https://eur-lex.europa.eu/eli/reg/2022/63/oj", None),
    "eu_2006_52": ("Директива 2006/52/EC", "https://eur-lex.europa.eu/eli/dir/2006/52/oj", None),
    "us_fda_color_additives": (
        "FDA — Color Additive Status List",
        "https://www.fda.gov/industry/color-additives/color-additive-status-list",
        None,
    ),
    "us_fda_red3_2025": (
        "FDA — FD&C Red No. 3",
        "https://www.fda.gov/food/food-additives-petitions/fdc-red-no-3",
        None,
    ),
    "us_fda_bvo_2024": (
        "FDA — Brominated Vegetable Oil",
        "https://www.fda.gov/food/food-additives-petitions/brominated-vegetable-oil-bvo",
        None,
    ),
    "eaeu_tr_ts_029_2012": ("ТР ТС 029/2012", "https://docs.eaeunion.org/docs/ru-ru/0045337/cncd_12072012_58", None),
}

# Добавки, которые сами являются аллергенами или содержат их по определению.
ADDITIVE_ALLERGENS = {
    "E1105": ["eggs"],
    **{code: ["sulphites"] for code in ("E220", "E221", "E222", "E223", "E224", "E225", "E226", "E227", "E228")},
}


async def load(version: str, changelog: str | None) -> None:
    async with SessionLocal() as session:
        now = datetime.now(UTC)
        dict_version = DictionaryVersion(version=version, status=DictionaryStatus.DRAFT, changelog=changelog)
        session.add(dict_version)
        await session.flush()

        # ---------- источники ----------
        for code, (name, url, license_) in DATA_SOURCES.items():
            await session.execute(
                insert(DataSource)
                .values(code=code, name=name, url=url, license=license_, retrieved_at=now)
                .on_conflict_do_update(
                    index_elements=[DataSource.code], set_={"name": name, "url": url, "retrieved_at": now}
                )
            )
        source_ids = dict((await session.execute(select(DataSource.code, DataSource.id))).all())

        # ---------- аллергены ----------
        for a in json.loads((DATA / "allergens.json").read_text(encoding="utf-8")):
            await session.execute(
                insert(Allergen)
                .values(code=a["code"], name=a["name"], off_tag=a["off_tag"])
                .on_conflict_do_update(
                    index_elements=[Allergen.code], set_={"name": a["name"], "off_tag": a["off_tag"]}
                )
            )
        allergen_ids = dict((await session.execute(select(Allergen.code, Allergen.id))).all())

        # Автоматические синонимы пересоздаются, ручные и от модераторов сохраняются.
        await session.execute(delete(IngredientAlias).where(IngredientAlias.source == "off"))
        taken_aliases = {
            (a, lang) for a, lang in (await session.execute(select(IngredientAlias.alias, IngredientAlias.lang))).all()
        }

        def alias_rows(aliases, **target):
            for alias, lang in aliases:
                if alias and (alias, lang) not in taken_aliases:
                    taken_aliases.add((alias, lang))
                    yield IngredientAlias(alias=alias, lang=lang, source="off", **target)

        # ---------- ингредиенты ----------
        ingredients = json.loads((DATA / "ingredients.json").read_text(encoding="utf-8"))
        templates = ingredients["rationale_templates"]

        for item in ingredients["items"]:
            values = {
                "off_taxonomy_id": item.get("off"),
                "name": item["name"],
                "risk": item["risk"],
                "rationale": templates[item["why"]],
                "version_id": dict_version.id,
            }
            await session.execute(
                insert(Ingredient)
                .values(slug=item["slug"], **values)
                .on_conflict_do_update(index_elements=[Ingredient.slug], set_=values)
            )
            ingredient_id = await session.scalar(select(Ingredient.id).where(Ingredient.slug == item["slug"]))
            names = [(normalize_text(n), lang) for lang, n in item["name"].items()]
            extra = [(normalize_text(a), lang) for lang, group in item.get("aliases", {}).items() for a in group]
            session.add_all(alias_rows([*names, *extra], ingredient_id=ingredient_id))
            await session.execute(delete(IngredientAllergen).where(IngredientAllergen.ingredient_id == ingredient_id))
            for code in item.get("allergens", []):
                session.add(IngredientAllergen(allergen_id=allergen_ids[code], ingredient_id=ingredient_id))

        # ---------- Е-добавки ----------
        build = json.loads((DATA / "additives.json").read_text(encoding="utf-8"))
        requeued = 0
        for rec in build["additives"]:
            existing = await session.scalar(select(Additive).where(Additive.code == rec["code"]))
            values = {
                "code_num": rec["code_num"],
                "name": rec["name"],
                "functional_classes": rec["functional_classes"],
                "iarc_group": rec["iarc_group"],
                "efsa_adi_mg_kg": rec["efsa_adi_mg_kg"],
                "version_id": dict_version.id,
            }
            if existing is None:
                additive = Additive(
                    code=rec["code"],
                    risk=rec["risk"],
                    rationale=rec["rationale"],
                    review_status=rec["review_status"],
                    conflict_notes=rec["conflict_notes"],
                    **values,
                )
                session.add(additive)
                await session.flush()
            else:
                additive = existing
                for key, value in values.items():
                    setattr(additive, key, value)
                if existing.review_status == ReviewStatus.APPROVED:
                    if existing.risk != rec["risk"]:
                        additive.review_status = ReviewStatus.NEEDS_REVIEW
                        additive.conflict_notes = (
                            f"Автоматическая оценка изменилась: {existing.risk} → {rec['risk']} "
                            f"(ручное решение сохранено). {rec['conflict_notes'] or ''}"
                        ).strip()
                        requeued += 1
                else:
                    additive.risk = rec["risk"]
                    additive.rationale = rec["rationale"]
                    additive.review_status = rec["review_status"]
                    additive.conflict_notes = rec["conflict_notes"]

            await session.execute(delete(AdditiveSourceFact).where(AdditiveSourceFact.additive_id == additive.id))
            seen_facts = set()
            for fact in rec["facts"]:
                source_id = source_ids.get(fact["source"])
                key = (source_id, fact["fact"])
                if source_id and key not in seen_facts:
                    seen_facts.add(key)
                    session.add(
                        AdditiveSourceFact(
                            additive_id=additive.id,
                            source_id=source_id,
                            fact=fact["fact"],
                            value=fact["value"],
                            retrieved_at=now,
                        )
                    )

            await session.execute(delete(AdditiveRegulation).where(AdditiveRegulation.additive_id == additive.id))
            for reg in rec["regulations"]:
                session.add(
                    AdditiveRegulation(
                        additive_id=additive.id,
                        jurisdiction=reg["jurisdiction"],
                        status=reg["status"],
                        note=reg["note"],
                        source_id=source_ids.get(reg["source"]),
                    )
                )

            session.add_all(alias_rows([(a["alias"], a["lang"]) for a in rec["aliases"]], additive_id=additive.id))
            session.add_all(alias_rows([(normalize_text(rec["code"]), "und")], additive_id=additive.id))

            await session.execute(delete(IngredientAllergen).where(IngredientAllergen.additive_id == additive.id))
            for code in ADDITIVE_ALLERGENS.get(rec["code"], []):
                session.add(IngredientAllergen(allergen_id=allergen_ids[code], additive_id=additive.id))

        # ---------- публикация ----------
        await session.execute(
            update(DictionaryVersion)
            .where(DictionaryVersion.status == DictionaryStatus.CURRENT)
            .values(status=DictionaryStatus.ARCHIVED)
        )
        await session.flush()
        dict_version.status = DictionaryStatus.CURRENT
        dict_version.published_at = datetime.now(UTC)
        await session.commit()

        additives_total = len(build["additives"])
        print(
            f"Опубликована версия словаря {version}: {additives_total} добавок, "
            f"{len(ingredients['items'])} ингредиентов"
        )
        if requeued:
            print(f"Возвращено на проверку после ручного решения: {requeued}")

        recalculated = await recalculate_stale(session, LexiconStore())
        print(f"Пересчитано продуктов: {recalculated}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--version", default=datetime.now(UTC).strftime("%Y.%m.%d-%H%M"))
    parser.add_argument("--changelog")
    args = parser.parse_args()
    asyncio.run(load(args.version, args.changelog))


if __name__ == "__main__":
    main()
