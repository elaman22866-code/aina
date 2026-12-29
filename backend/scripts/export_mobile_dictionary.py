"""Словарь и эталоны анализа для приложения, работающего без сервера.

    uv run python scripts/export_mobile_dictionary.py          # записать файлы
    uv run python scripts/export_mobile_dictionary.py --check  # CI: файлы совпадают с данными

Пишет два файла в mobile/:
* assets/dictionary.json — добавки и ингредиенты в формате GET /api/v1/dictionary/export,
  собранные прямо из data/*.json, без базы данных;
* src/lib/analysis/__fixtures__/parity.json — результаты Python-анализа для набора составов.
  Jest-тест сверяет с ними TypeScript-порт, чтобы телефон оценивал так же, как сервер.

Синонимы распределяются по тем же правилам, что в load_dictionary.py: ингредиенты занимают
синоним первыми, пара (синоним, язык) достаётся только одной записи.
"""

import argparse
import hashlib
import json
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))

from app.domain.allergens import ADDITIVE_ALLERGENS  # noqa: E402
from app.domain.analysis import analyze_text  # noqa: E402
from app.domain.lexicon import Lexicon  # noqa: E402
from app.domain.normalize import normalize_text  # noqa: E402
from app.domain.presenter import present_analysis  # noqa: E402

DATA = BACKEND / "data"
MOBILE = BACKEND.parent / "mobile"
DICTIONARY_PATH = MOBILE / "assets" / "dictionary.json"
FIXTURES_PATH = MOBILE / "src" / "lib" / "analysis" / "__fixtures__" / "parity.json"

# Составы для сверки порта: примеры из тестов backend и типичные этикетки из OFF.
PARITY_TEXTS = [
    "вода питьевая, соль, лимонная кислота",
    "свинина, вода, соль, фиксатор окраски: нитрит натрия",
    "мука пшеничная, сахар, соль, E471",
    "сахар, масло пальмовое, E471, E621, E211, E150d",
    "вода, E250, E102",
    "сахар, мука пшеничная, вода, соль",
    "мука пшеничная, вода, соль, лимонная кислота, сахар",
    "сахар, печенье (сахар, мука пшеничная), E330, лимонная кислота",
    "печенье (мука пшеничная, соль)",
    "экстракт розмарина, камедь ксантановая, вода, порошок из ламинарии",
    "экстракт розмарина, камедь ксантановая, порошок из ламинарии, E102",
    "Состав: вода, сахар, соль.",
    "Құрамы: су, қант, тұз",
    "Состав: мука пшеничная, сахар, эмульгатор: лецитин соевый. Может содержать следы орехов, кунжута, молока.",
    "Состав: сахар, какао. Может содержать следы орехов, кунжута.",
    "свинина (45%), мука пшеничная 12,5 %, молоко сухое не менее 3%",
    "регуляторы кислотности: лимонная кислота и цитрат натрия, соль",
    "соль, консерванты: E211, E202, ароматизатор",
    "глазурь (сахар, какао-масло, эмульгатор: лецитин соевый)",
    "шоколад (сахар, какао-масса, соль",
    "мука пшенич-\nная, са-\nхар,\nсоль",
    "сахар, вода. Пищевая ценность в 100 г: белки 0 г. Хранить при температуре до +25°C",
    "краситель сахарный колер IV (Е150d), вода",
    "E330 (лимонная кислота), глугамат натрия",
    "Состав: свинина, вода питьевая, соль поваренная пищевая, молоко сухое, "
    "усилитель вкуса и аромата глутамат натрия 1-замещенный, "
    "фиксатор окраски: нитрит натрия (Е250), антиокислитель: E330. Может содержать следы сои.",
    "Состав: печенье (мука пшеничная, сахар, масло пальмовое), жир растительный (пальмовый), "
    "сыворотка молочная сухая, меланж яичный, разрыхлитель E500(ii), ароматизатор ванилин.",
    "вода;; сахар ,  , соль",
    "Ingredients: sugar, palm oil, hazelnuts 13%, skimmed milk powder 8.7%, fat-reduced cocoa 7.4%, "
    "emulsifier: lecithins (soya), vanillin.",
    "Ingredients: water, sugar, carbon dioxide, colour (caramel E150d), phosphoric acid, "
    "natural flavourings including caffeine. May contain traces of nuts.",
    "Құрамы: бидай ұны, қант, өсімдік майы, тұз, қопсытқыш: натрий гидрокарбонаты (Е500), "
    "эмульгатор соя лецитині (Е322).",
    "сахар, патока, вода, желирующий агент пектин, регулятор кислотности лимонная кислота, "
    "ароматизатор идентичный натуральному, краситель кармуазин (Е122), тартразин (Е102)",
    "молоко нормализованное, закваска, стабилизатор E1422, сахар 7%, консервант сорбат калия",
    "Е33О, Е-471, е 322, E160a(ii), e450iii",
    # Латинские буквы-двойники внутри русских и казахских слов
    "Cостав: Cахар, mолоко сухoе, маcло пaльмовое, peгулятор кислотности E330. Mожет cодержать следы аpахиса",
    "Құрамы: қант, өсiмдiк майы, тұз, эмульгатор соя лецитинi (E322)",
    "",
]


def build_dictionary() -> dict:
    allergens = json.loads((DATA / "allergens.json").read_text(encoding="utf-8"))
    ingredients_src = json.loads((DATA / "ingredients.json").read_text(encoding="utf-8"))
    additives_src = json.loads((DATA / "additives.json").read_text(encoding="utf-8"))
    templates = ingredients_src["rationale_templates"]

    taken: set[tuple[str, str]] = set()

    def claim(pairs) -> list[str]:
        accepted = []
        for alias, lang in pairs:
            if alias and (alias, lang) not in taken:
                taken.add((alias, lang))
                accepted.append(alias)
        return accepted

    ingredients = []
    for index, item in enumerate(ingredients_src["items"], start=1):
        names = [(normalize_text(n), lang) for lang, n in item["name"].items()]
        extra = [(normalize_text(a), lang) for lang, group in item.get("aliases", {}).items() for a in group]
        ingredients.append(
            {
                "id": index,
                "key": item["slug"],
                "name": item["name"],
                "risk": item["risk"],
                "rationale": templates[item["why"]],
                "allergens": item.get("allergens", []),
                "aliases": claim([*names, *extra]),
            }
        )

    additives = []
    for index, rec in enumerate(additives_src["additives"], start=1):
        pairs = [(a["alias"], a["lang"]) for a in rec["aliases"]]
        pairs.append((normalize_text(rec["code"]), "und"))
        additives.append(
            {
                "id": index,
                "key": rec["code"],
                "name": rec["name"],
                "risk": rec["risk"],
                "rationale": rec["rationale"],
                "allergens": ADDITIVE_ALLERGENS.get(rec["code"], []),
                "aliases": claim(pairs),
            }
        )

    body = {
        "additives": additives,
        "ingredients": ingredients,
        "allergens": [{"code": a["code"], "name": a["name"], "off_tag": a["off_tag"]} for a in allergens],
    }
    # Версия зависит только от содержимого: одинаковые данные дают одинаковый файл.
    digest = hashlib.sha256(json.dumps(body, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:8]
    return {"version": f"{additives_src['generated_at'][:10]}-{digest}", **body}


def build_fixtures(dictionary: dict) -> list[dict]:
    lexicon = Lexicon.from_export(dictionary)
    cases = []
    for text in PARITY_TEXTS:
        for lang in ("ru", "kk", "en"):
            cases.append(
                {"text": text, "lang": lang, "expected": present_analysis(analyze_text(text, lexicon), lexicon, lang)}
            )
    return cases


def dump(data) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="не писать файлы, а проверить, что они актуальны")
    args = parser.parse_args()

    dictionary = build_dictionary()
    outputs = {DICTIONARY_PATH: dump(dictionary), FIXTURES_PATH: dump(build_fixtures(dictionary))}

    if args.check:
        stale = [p for p, content in outputs.items() if not p.exists() or p.read_text(encoding="utf-8") != content]
        for path in stale:
            print(f"Устарел: {path.relative_to(BACKEND.parent)}")
        if stale:
            print("Запустите: uv run python scripts/export_mobile_dictionary.py")
            sys.exit(1)
        print("Словарь и эталоны для приложения актуальны")
        return

    for path, content in outputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8", newline="\n")
        print(f"{path.relative_to(BACKEND.parent)}: {len(content.encode()) // 1024} КБ")
    print(
        f"Версия {dictionary['version']}: {len(dictionary['additives'])} добавок, "
        f"{len(dictionary['ingredients'])} ингредиентов"
    )


if __name__ == "__main__":
    main()
