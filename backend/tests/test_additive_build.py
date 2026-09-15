from app.dictionary_build.additives import build_record, code_from_off_id

IARC = {
    "E250": {"group": "2A", "agent": "nitrite", "relation": "agent"},
    "E150d": {"group": "2B", "agent": "4-MEI", "relation": "impurity"},
    "E954": {"group": "3", "agent": "saccharin", "relation": "agent"},
}
REGS = {
    "E171": [
        {
            "code": "E171",
            "jurisdiction": "EU",
            "status": "banned",
            "source": "eu",
            "verified": True,
            "note": {"ru": "Запрещён в ЕС.", "en": "Banned in the EU."},
        }
    ],
    "E129": [
        {
            "code": "E129",
            "jurisdiction": "EU",
            "status": "warning_label",
            "source": "eu",
            "verified": True,
            "note": {"ru": "", "en": ""},
        }
    ],
    "E123": [
        {
            "code": "E123",
            "jurisdiction": "EAEU",
            "status": "banned",
            "source": "eaeu",
            "verified": False,
            "note": {"ru": "", "en": ""},
        }
    ],
}
NAMES = {"E250": {"ru": "нитрит натрия", "kk": "натрий нитриті", "aliases": ["натрия нитрит"]}}


def entry(name_en, **fields):
    data = {"name": {"en": name_en}}
    data.update({k: {"en": v} for k, v in fields.items()})
    return data


def build(off_id, e, taxonomy=None):
    taxonomy = taxonomy or {off_id: e}
    return build_record(off_id, e, taxonomy, IARC, REGS, NAMES)


def test_code_from_off_id():
    assert code_from_off_id("en:e330") == "E330"
    assert code_from_off_id("en:e160aii") == "E160a(ii)"
    assert code_from_off_id("en:e14xx") is None
    assert code_from_off_id("xx:e364") is None


def test_iarc_agent_makes_red_and_always_needs_review():
    r = build("en:e250", entry("E250 - Sodium nitrite", efsa_evaluation_overexposure_risk="en:high"))
    assert r.risk == "red"
    assert r.review_status == "needs_review"
    assert r.iarc_group == "2A"
    assert r.rationale["ru"].startswith("IARC (ВОЗ): группа 2A")
    assert r.name == {"en": "Sodium nitrite", "ru": "нитрит натрия", "kk": "натрий нитриті"}
    assert {"alias": "натрия нитрит", "lang": "ru"} in r.aliases


def test_eu_ban_makes_red():
    r = build("en:e171", entry("E171 - Titanium dioxide"))
    assert r.risk == "red"


def test_iarc_impurity_is_yellow_with_conflict():
    r = build("en:e150d", entry("E150d - Sulphite ammonia caramel"))
    assert r.risk == "yellow"
    assert r.review_status == "needs_review"
    assert r.iarc_group is None


def test_iarc_group_3_does_not_raise_risk():
    r = build("en:e954", entry("E954 - Saccharin"))
    assert r.risk == "green"
    assert r.iarc_group == "3"


def test_efsa_overexposure_high_is_yellow_auto():
    r = build("en:e211", entry("E211 - Sodium benzoate", efsa_evaluation_overexposure_risk="en:high"))
    assert (r.risk, r.review_status) == ("yellow", "auto")


def test_warning_label_conflicting_with_efsa_goes_to_review():
    r = build("en:e129", entry("E129 - Allura red", efsa_evaluation_overexposure_risk="en:no"))
    assert r.risk == "yellow"
    assert r.review_status == "needs_review"


def test_unverified_regulation_goes_to_review_without_changing_risk():
    r = build("en:e123", entry("E123 - Amaranth"))
    assert r.risk == "green"
    assert r.review_status == "needs_review"
    assert "не сверен" in r.conflict_notes[0]


def test_green_on_anses_list_goes_to_review():
    r = build("en:e170", entry("E170 - Calcium carbonate", anses_additives_of_interest="yes"))
    assert (r.risk, r.review_status) == ("green", "needs_review")


def test_plain_green_is_auto():
    r = build("en:e330", entry("E330 - Citric acid", efsa_evaluation="Re-evaluation"))
    assert (r.risk, r.review_status) == ("green", "auto")
    assert "EFSA оценила" in r.rationale["ru"]


def test_sub_variant_inherits_parent_efsa_and_name():
    parent = entry("E450 - Diphosphates", efsa_evaluation_overexposure_risk="en:high")
    child = {"name": {"en": "E450iii"}, "parents": ["en:e450"]}
    taxonomy = {"en:e450": parent, "en:e450iii": child}
    r = build("en:e450iii", child, taxonomy)
    assert r.code == "E450(iii)"
    assert r.risk == "yellow"
    assert r.name["en"] == "Diphosphates (iii)"
    assert r.parent_code == "E450"
