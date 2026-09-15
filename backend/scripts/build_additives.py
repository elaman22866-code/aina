"""Сборка базы Е-добавок из открытых источников.

    uv run python scripts/build_additives.py            # из кэша, скачает таксономию при отсутствии
    uv run python scripts/build_additives.py --refresh  # перекачать таксономию Open Food Facts

Результат (коммитится в репозиторий, чтобы изменения классификации проходили ревью):
    data/additives.json                        — база для scripts/load_dictionary.py
    data/review/additives_needs_review.md|csv  — список на ручную проверку перед релизом
    data/review/translations_kk.csv            — казахские названия без вычитки
"""

import argparse
import csv
import json
import sys
import urllib.request
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from app.dictionary_build.additives import AdditiveRecord, build_record  # noqa: E402

DATA = BACKEND / "data"
TAXONOMY_URL = "https://static.openfoodfacts.org/data/taxonomies/additives.json"
TAXONOMY_CACHE = DATA / "cache" / "off_additives.json"
USER_AGENT = "Sostav/0.1 (sostav-scanner dictionary build)"


def load_taxonomy(refresh: bool) -> dict:
    if refresh or not TAXONOMY_CACHE.exists():
        TAXONOMY_CACHE.parent.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(TAXONOMY_URL, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(request, timeout=120) as resp:  # noqa: S310 — фиксированный https URL
            TAXONOMY_CACHE.write_bytes(resp.read())
        print(f"Скачана таксономия OFF → {TAXONOMY_CACHE.relative_to(BACKEND)}")
    return json.loads(TAXONOMY_CACHE.read_text(encoding="utf-8"))


def load_sources() -> tuple[dict, dict, dict]:
    iarc = json.loads((DATA / "sources" / "iarc.json").read_text(encoding="utf-8"))
    iarc.pop("_about", None)
    reg_file = json.loads((DATA / "sources" / "regulations.json").read_text(encoding="utf-8"))
    regulations: dict[str, list[dict]] = {}
    for entry in reg_file["entries"]:
        entry = {**entry, "source_url": reg_file["sources"][entry["source"]]}
        regulations.setdefault(entry["code"], []).append(entry)
    names = json.loads((DATA / "sources" / "names.json").read_text(encoding="utf-8"))
    names.pop("_about", None)
    return iarc, regulations, names


def dedupe_aliases(records: list[AdditiveRecord]) -> list[str]:
    """Синоним должен вести к одной добавке. При конфликте оставляем его родительскому коду."""
    owners: dict[tuple[str, str], AdditiveRecord] = {}
    dropped = []
    for rec in sorted(records, key=lambda r: (r.parent_code is not None, r.code_num, r.code)):
        kept = []
        for alias in rec.aliases:
            key = (alias["alias"], alias["lang"])
            if key in owners:
                dropped.append(f"{alias['alias']} ({alias['lang']}): {rec.code} → оставлен у {owners[key].code}")
                continue
            owners[key] = rec
            kept.append(alias)
        rec.aliases = kept
    return dropped


def write_review(records: list[AdditiveRecord]) -> list[AdditiveRecord]:
    review = [r for r in records if r.review_status == "needs_review"]
    order = {"red": 0, "yellow": 1, "green": 2}
    review.sort(key=lambda r: (order[r.risk], r.code_num, r.code))
    out = DATA / "review"
    out.mkdir(parents=True, exist_ok=True)

    with (out / "additives_needs_review.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, delimiter=";")
        writer.writerow(
            [
                "code",
                "name_ru",
                "auto_risk",
                "why_review",
                "rationale_ru",
                "iarc",
                "regulations",
                "efsa",
                "your_decision",
            ]
        )
        for r in review:
            writer.writerow(
                [
                    r.code,
                    r.name.get("ru") or r.name.get("en"),
                    r.risk,
                    "; ".join(r.conflict_notes),
                    r.rationale["ru"],
                    r.iarc_group or next((f["value"]["group"] for f in r.facts if f["source"] == "iarc"), ""),
                    ", ".join(
                        f"{x['jurisdiction']}:{x['status']}{'' if x['verified'] else '?'}" for x in r.regulations
                    ),
                    next((f["value"] for f in r.facts if f["fact"] == "overexposure_risk"), ""),
                    "",
                ]
            )

    lines = [
        "# Е-добавки на ручную проверку",
        "",
        f"Сгенерировано {datetime.now(UTC):%Y-%m-%d} скриптом `scripts/build_additives.py`. "
        "Решение фиксируется в админке (`/admin/additives/review`) или в колонке `your_decision` CSV.",
        "",
    ]
    titles = {
        "red": "Красные (проверяются все)",
        "yellow": "Жёлтые с расхождением источников",
        "green": "Зелёные с расхождением источников",
    }
    for risk in ("red", "yellow", "green"):
        group = [r for r in review if r.risk == risk]
        if not group:
            continue
        lines += [
            f"## {titles[risk]} — {len(group)}",
            "",
            "| Код | Название | Почему на проверке | Обоснование |",
            "|---|---|---|---|",
        ]
        for r in group:
            name = (r.name.get("ru") or r.name.get("en") or "").replace("|", "/")
            lines.append(f"| {r.code} | {name} | {'; '.join(r.conflict_notes)} | {r.rationale['ru']} |")
        lines.append("")
    (out / "additives_needs_review.md").write_text("\n".join(lines), encoding="utf-8")

    with (out / "translations_kk.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f, delimiter=";")
        writer.writerow(["code", "name_ru", "name_kk", "kk_source", "corrected_kk"])
        # Все строки: и ручные, и из OFF переводы требуют вычитки носителем; пустые — перевода нет.
        for r in sorted(records, key=lambda r: (r.code_num, r.code)):
            writer.writerow([r.code, r.name.get("ru", ""), r.name.get("kk", ""), r.kk_source or "нет", ""])
    return review


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh", action="store_true", help="перекачать таксономию Open Food Facts")
    args = parser.parse_args()

    taxonomy = load_taxonomy(args.refresh)
    iarc, regulations, names = load_sources()

    records = [
        rec
        for off_id, entry in taxonomy.items()
        if (rec := build_record(off_id, entry, taxonomy, iarc, regulations, names)) is not None
    ]
    records.sort(key=lambda r: (r.code_num, r.code))
    dropped = dedupe_aliases(records)

    known = {r.code for r in records}
    missing_names = sorted(set(names) - known)
    missing_iarc = sorted(set(iarc) - known)
    missing_regs = sorted(set(regulations) - known)

    (DATA / "additives.json").write_text(
        json.dumps(
            {
                "generated_at": datetime.now(UTC).isoformat(timespec="seconds"),
                "sources": {
                    "off_additives_taxonomy": TAXONOMY_URL,
                    "iarc": "data/sources/iarc.json",
                    "regulations": "data/sources/regulations.json",
                    "names": "data/sources/names.json",
                },
                "additives": [r.to_json() for r in records],
            },
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )
    review = write_review(records)

    risks = Counter(r.risk for r in records)
    print(f"Добавок: {len(records)} — red {risks['red']}, yellow {risks['yellow']}, green {risks['green']}")
    print(f"На ручную проверку: {len(review)} → data/review/additives_needs_review.md")
    print(
        f"Казахские названия: вручную {sum(r.kk_source == 'manual' for r in records)}, "
        f"из OFF {sum(r.kk_source == 'off' for r in records)}, нет {sum(r.kk_source is None for r in records)}"
    )
    if dropped:
        print(f"Снято конфликтующих синонимов: {len(dropped)}")
    for label, codes in (
        ("names.json", missing_names),
        ("iarc.json", missing_iarc),
        ("regulations.json", missing_regs),
    ):
        if codes:
            print(f"Коды из {label}, которых нет в таксономии OFF: {', '.join(codes)}")


if __name__ == "__main__":
    main()
