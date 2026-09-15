"""Автоматическая классификация Е-добавок по открытым источникам.

Вход: запись таксономии Open Food Facts (включает выводы EFSA и список ANSES),
курированные IARC и регуляторные статусы, ручные названия. Выход — AdditiveRecord
с цветом, обоснованием на трёх языках, сырыми фактами и флагом ручной проверки.

Правила цвета:
  red    — IARC 1/2A/2B для самого вещества, или запрет в ЕС
  yellow — EFSA: риск превышения ДСД (high/moderate), ограничение или обязательная
           предупреждающая маркировка в ЕС, запрет в США/ЕАЭС, IARC 2B для примеси
  green  — сигналов риска в источниках нет

На ручную проверку (needs_review): все красные; все, где источники противоречат друг другу;
все с непроверенным регуляторным статусом; зелёные из списка ANSES.
"""

import re
from dataclasses import dataclass, field

from app.domain.normalize import find_e_codes, normalize_text

IARC_DESC = {
    "1": ("канцероген для человека", "адам үшін канцероген", "carcinogenic to humans"),
    "2A": ("вероятный канцероген для человека", "адам үшін ықтимал канцероген", "probably carcinogenic to humans"),
    "2B": ("возможный канцероген для человека", "адам үшін канцероген болуы мүмкін", "possibly carcinogenic to humans"),
}
CARCINOGENIC_GROUPS = set(IARC_DESC)
CHILD_GROUPS = {"en:children", "en:toddlers", "en:infants"}
_CODE_ONLY_RE = re.compile(r"E\s?\d{3,4}[a-h]?(?:\([ivx]+\)|[ivx]+)?", re.IGNORECASE)
_NAME_PREFIX_RE = re.compile(r"^\s*E\s?\d{3,4}[a-z]*(?:\([ivx]+\))?\s*[-–—:]\s*", re.IGNORECASE)


@dataclass
class Reason:
    ru: str
    kk: str
    en: str
    weight: int  # чем выше, тем раньше в обосновании


@dataclass
class AdditiveRecord:
    code: str
    code_num: int
    off_id: str
    name: dict[str, str]
    functional_classes: list[str]
    risk: str
    rationale: dict[str, str]
    iarc_group: str | None
    efsa_adi_mg_kg: float | None
    review_status: str
    conflict_notes: list[str]
    facts: list[dict]
    regulations: list[dict]
    aliases: list[dict]
    kk_source: str | None  # manual / off / None — нужна ли вычитка перевода
    parent_code: str | None = None
    reasons: list[Reason] = field(default_factory=list, repr=False)

    def to_json(self) -> dict:
        data = {k: v for k, v in self.__dict__.items() if k != "reasons"}
        data["conflict_notes"] = "; ".join(self.conflict_notes) or None
        return data


def off_value(entry: dict, key: str) -> str | None:
    value = entry.get(key)
    if isinstance(value, dict):
        return value.get("en")
    return value


def split_tags(value: str | None) -> list[str]:
    return [t.strip() for t in (value or "").split(",") if t.strip()]


def strip_code_prefix(name: str) -> str:
    return _NAME_PREFIX_RE.sub("", name).strip()


def _clean_names(entry: dict) -> dict[str, str]:
    """Названия ru/kk/en без префикса «E330 - » и без «названий», состоящих из одного кода."""
    result = {}
    for lang, raw in entry.get("name", {}).items():
        if lang not in ("ru", "kk", "en"):
            continue
        clean = strip_code_prefix(raw)
        if clean and not _CODE_ONLY_RE.fullmatch(clean):
            result[lang] = clean
    return result


def code_from_off_id(off_id: str) -> str | None:
    if not off_id.startswith("en:"):
        return None
    codes = find_e_codes(off_id[3:])
    return codes[0] if codes and codes[0].lower().replace("(", "").replace(")", "") == off_id[3:] else None


def base_code(code: str) -> str:
    """E160a(ii) → E160a; E150d → E150d."""
    return code.split("(")[0]


def build_record(
    off_id: str,
    entry: dict,
    taxonomy: dict[str, dict],
    iarc: dict[str, dict],
    regulations: dict[str, list[dict]],
    names: dict[str, dict],
) -> AdditiveRecord | None:
    code = code_from_off_id(off_id)
    if code is None:
        return None
    code_num = int(re.match(r"E(\d+)", code).group(1))

    parent_id = (entry.get("parents") or [None])[0]
    parent = taxonomy.get(parent_id) if parent_id else None
    parent_code = code_from_off_id(parent_id) if parent_id else None

    def inherited(key: str) -> str | None:
        """Подвид (E450(iii)) наследует выводы EFSA родителя, если своих нет."""
        return off_value(entry, key) or (off_value(parent, key) if parent else None)

    # ---------- названия ----------
    # Ручные названия не наследуются подвидами: у E160a(ii) своё название, иначе синонимы совпадут.
    manual = names.get(code)
    off_names = _clean_names(entry)
    if not off_names and parent is not None and parent_code:
        # У подвидов OFF часто нет названия, только «E450iii» — берём родительское с номером подвида.
        variant = code.removeprefix(parent_code)
        parent_names = {
            **_clean_names(parent),
            **{k: v for k, v in (names.get(parent_code) or {}).items() if k in ("ru", "kk")},
        }
        off_names = {lang: f"{n} {variant}" for lang, n in parent_names.items()}
    name = {lang: n for lang, n in off_names.items() if n}
    kk_source = "off" if name.get("kk") else None
    if manual:
        name.update({lang: manual[lang] for lang in ("ru", "kk") if manual.get(lang)})
        if manual.get("kk"):
            kk_source = "manual"
    if not (name.get("ru") or name.get("en")):
        return None

    aliases: dict[tuple[str, str], None] = {}
    for lang, n in off_names.items():
        if n:
            aliases[(normalize_text(n), lang)] = None
    for lang in ("ru", "kk"):
        if manual and manual.get(lang):
            aliases[(normalize_text(manual[lang]), lang)] = None
    for alias in (manual or {}).get("aliases", []):
        aliases[(normalize_text(alias), "ru")] = None

    classes = [t.removeprefix("en:") for t in split_tags(inherited("additives_classes"))]

    # ---------- сигналы ----------
    reasons: list[Reason] = []
    conflicts: list[str] = []
    facts: list[dict] = []
    red = yellow = green_evidence = False

    iarc_entry = iarc.get(code) or iarc.get(base_code(code))
    iarc_group = None
    if iarc_entry:
        facts.append({"source": "iarc", "fact": "group", "value": iarc_entry})
        group = iarc_entry["group"]
        if group in CARCINOGENIC_GROUPS:
            ru, kk, en = IARC_DESC[group]
            if iarc_entry.get("relation") == "impurity":
                yellow = True
                conflicts.append(f"IARC {group} относится к примеси/продукту распада, а не к самой добавке")
                reasons.append(
                    Reason(
                        f"При производстве может содержать вещество из группы IARC {group} ({ru}).",
                        f"Өндіріс кезінде IARC {group} тобындағы зат болуы мүмкін ({kk}).",
                        f"May contain a substance classified as IARC Group {group} ({en}).",
                        80,
                    )
                )
            else:
                red = True
                iarc_group = group
                reasons.append(
                    Reason(
                        f"IARC (ВОЗ): группа {group} — {ru}.",
                        f"IARC (ДДСҰ): {group} тобы — {kk}.",
                        f"IARC (WHO): Group {group} — {en}.",
                        100,
                    )
                )
        else:
            iarc_group = group

    regs = regulations.get(code, []) or regulations.get(base_code(code), [])
    for reg in regs:
        facts.append(
            {"source": reg["source"], "fact": f"regulation_{reg['jurisdiction'].lower()}", "value": reg["status"]}
        )
        if not reg.get("verified", False):
            conflicts.append(f"Статус в {reg['jurisdiction']} ({reg['status']}) не сверен с первоисточником")
            continue
        j, status = reg["jurisdiction"], reg["status"]
        if j == "EU" and status == "banned":
            red = True
            reasons.append(Reason(reg["note"]["ru"], "Еуропалық Одақта тыйым салынған.", reg["note"]["en"], 95))
        elif status == "banned":
            yellow = True
            place_kk = {"US": "АҚШ-та", "EAEU": "ЕАЭО-да"}.get(j, j)
            reasons.append(Reason(reg["note"]["ru"], f"{place_kk} тыйым салынған.", reg["note"]["en"], 70))
        elif status == "restricted":
            yellow = True
            reasons.append(
                Reason(
                    reg["note"]["ru"], "Еуропалық Одақта тек жекелеген өнімдерде рұқсат етілген.", reg["note"]["en"], 60
                )
            )
        elif status == "warning_label":
            yellow = True
            reasons.append(
                Reason(
                    "В ЕС на упаковке обязательно предупреждение: "
                    "может неблагоприятно влиять на активность и внимание у детей.",
                    "ЕО-да қаптамада ескерту міндетті: балалардың белсенділігі мен зейініне жағымсыз әсер етуі мүмкін.",
                    "EU requires a warning: may have an adverse effect on activity and attention in children.",
                    75,
                )
            )

    overexposure = (inherited("efsa_evaluation_overexposure_risk") or "").removeprefix("en:") or None
    if overexposure:
        facts.append({"source": "off_efsa", "fact": "overexposure_risk", "value": overexposure})
    exposed_groups = set(split_tags(inherited("efsa_evaluation_exposure_95th_greater_than_adi")))
    if overexposure == "high":
        yellow = True
        kids = bool(exposed_groups & CHILD_GROUPS)
        reasons.append(
            Reason(
                "EFSA: часть потребителей"
                + (", особенно дети," if kids else "")
                + " превышает допустимую суточную дозу.",
                "EFSA: тұтынушылардың бір бөлігі"
                + (", әсіресе балалар," if kids else "")
                + " рұқсат етілген тәуліктік мөлшерден асады.",
                "EFSA: some consumers"
                + (", especially children," if kids else "")
                + " exceed the acceptable daily intake.",
                65,
            )
        )
    elif overexposure == "moderate":
        yellow = True
        reasons.append(
            Reason(
                "EFSA: при высоком потреблении возможно превышение допустимой суточной дозы.",
                "EFSA: көп тұтынғанда рұқсат етілген тәуліктік мөлшерден асуы мүмкін.",
                "EFSA: high consumers may exceed the acceptable daily intake.",
                50,
            )
        )
    elif overexposure == "no":
        green_evidence = True

    efsa_eval = inherited("efsa_evaluation")
    if efsa_eval:
        facts.append(
            {
                "source": "off_efsa",
                "fact": "evaluation",
                "value": {
                    "title": efsa_eval,
                    "date": inherited("efsa_evaluation_date"),
                    "url": inherited("efsa_evaluation_url"),
                },
            }
        )
        green_evidence = True

    adi_raw = inherited("efsa_evaluation_adi")
    adi = None
    if adi_raw:
        try:
            adi = float(adi_raw)
            facts.append({"source": "off_efsa", "fact": "adi_mg_kg", "value": adi})
        except ValueError:
            pass

    anses = off_value(entry, "anses_additives_of_interest") == "yes"
    if anses:
        facts.append({"source": "off_anses", "fact": "additive_of_interest", "value": True})

    # ---------- итог ----------
    if red:
        risk = "red"
        conflicts.insert(0, "Красная добавка — обязательная ручная проверка")
    elif yellow:
        risk = "yellow"
    else:
        risk = "green"

    if overexposure == "no" and (red or any(r["status"] in ("banned", "restricted", "warning_label") for r in regs)):
        conflicts.append("EFSA не видит превышения ДСД, но есть запрет/ограничение/маркировка")
    if risk == "green" and anses:
        conflicts.append("ANSES включило добавку в список требующих внимания, других сигналов риска нет")

    if not reasons:
        if green_evidence:
            reasons.append(
                Reason(
                    "EFSA оценила добавку; других сигналов риска в источниках (IARC, регламенты ЕС и США) нет.",
                    "EFSA қоспаны бағалаған; басқа дереккөздерде (IARC, ЕО мен АҚШ регламенттері) қауіп белгілері жоқ.",
                    "Evaluated by EFSA; no risk signals in other sources (IARC, EU and US regulations).",
                    10,
                )
            )
        else:
            reasons.append(
                Reason(
                    "В использованных источниках (EFSA, IARC, регламенты ЕС и США) сигналов риска нет.",
                    "Пайдаланылған дереккөздерде (EFSA, IARC, ЕО мен АҚШ регламенттері) қауіп белгілері жоқ.",
                    "No risk signals in the sources used (EFSA, IARC, EU and US regulations).",
                    0,
                )
            )

    top = sorted(reasons, key=lambda r: -r.weight)[:2]
    rationale = {lang: " ".join(getattr(r, lang) for r in top) for lang in ("ru", "kk", "en")}

    return AdditiveRecord(
        code=code,
        code_num=code_num,
        off_id=off_id,
        name=name,
        functional_classes=classes,
        risk=risk,
        rationale=rationale,
        iarc_group=iarc_group,
        efsa_adi_mg_kg=adi,
        review_status="needs_review" if conflicts else "auto",
        conflict_notes=conflicts,
        facts=facts,
        regulations=[{k: reg[k] for k in ("jurisdiction", "status", "note", "source", "verified")} for reg in regs],
        aliases=[{"alias": a, "lang": lang} for a, lang in aliases if a],
        kk_source=kk_source,
        parent_code=parent_code,
        reasons=reasons,
    )
