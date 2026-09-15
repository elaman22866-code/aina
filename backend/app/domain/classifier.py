"""Итоговая оценка продукта по сопоставленным ингредиентам.

Правила (продуктовые решения, меняются здесь и больше нигде):

* Общий цвет = худший известный компонент. Одна красная добавка делает продукт красным,
  потому что риск связан с веществом, а не с его долей.
* Скор 0–100 уточняет положение внутри цвета и всегда попадает в его диапазон:
  красный 0–39, жёлтый 40–69, зелёный 70–100. Цвет и число не противоречат друг другу.
  Внутри диапазона скор = 100 минус штрафы, пропорционально сжатый в диапазон.
* Нераспознанные компоненты не штрафуют, но при покрытии ниже 50 % и отсутствии красных
  продукт получает unknown: честнее сказать «не удалось оценить», чем показать зелёный.
* Жёлтые ингредиенты (сахар, пальмовое масло) весят больше в первых позициях состава —
  там их доля максимальна. Для добавок позиция не важна.
"""

from dataclasses import dataclass, field

from app.domain.lexicon import EntryKind, Risk
from app.domain.matcher import Match
from app.domain.parser import ParsedIngredient

RED_FIRST_PENALTY = 35
RED_NEXT_PENALTY = 15
YELLOW_PENALTY = 10
YELLOW_MINOR_PENALTY = 5  # жёлтый ингредиент не в первых позициях
YELLOW_PENALTY_CAP = 45
MAJOR_POSITIONS = 3
MIN_COVERAGE = 0.5

BANDS: dict[Risk, tuple[int, int]] = {
    Risk.RED: (0, 39),
    Risk.YELLOW: (40, 69),
    Risk.GREEN: (70, 100),
}


@dataclass
class ScoredComponent:
    item: ParsedIngredient
    match: Match
    top_position: int

    @property
    def risk(self) -> Risk:
        return self.match.entry.risk if self.match.entry else Risk.UNKNOWN


@dataclass
class Classification:
    score: int | None
    overall: Risk
    counts: dict[str, int]
    coverage: float
    highlights: list[dict] = field(default_factory=list)


def classify(components: list[ScoredComponent]) -> Classification:
    counts = {r.value: 0 for r in Risk}
    unique: dict[tuple[EntryKind, int], ScoredComponent] = {}
    unknown = 0

    for comp in components:
        if comp.item.children:
            continue  # составной ингредиент оценивается через свои вложенные компоненты
        if comp.match.entry is None:
            unknown += 1
            continue
        key = (comp.match.entry.kind, comp.match.entry.id)
        # При дублях оставляем самое раннее вхождение — оно определяет вес ингредиента.
        if key not in unique or comp.top_position < unique[key].top_position:
            unique[key] = comp

    for comp in unique.values():
        counts[comp.risk.value] += 1
    counts[Risk.UNKNOWN.value] = unknown

    total = len(unique) + unknown
    if total == 0:
        return Classification(score=None, overall=Risk.UNKNOWN, counts=counts, coverage=0.0)
    coverage = round(len(unique) / total, 3)

    reds = [c for c in unique.values() if c.risk is Risk.RED]
    yellows = [c for c in unique.values() if c.risk is Risk.YELLOW]

    penalty = 0
    if reds:
        penalty += RED_FIRST_PENALTY + RED_NEXT_PENALTY * (len(reds) - 1)
    yellow_penalty = sum(_yellow_weight(c) for c in yellows)
    penalty += min(yellow_penalty, YELLOW_PENALTY_CAP)
    raw_score = max(0, 100 - penalty)

    if reds:
        overall = Risk.RED
    elif coverage < MIN_COVERAGE:
        overall = Risk.UNKNOWN
    elif yellows:
        overall = Risk.YELLOW
    else:
        overall = Risk.GREEN

    if overall is Risk.UNKNOWN:
        score = None
    else:
        # Сырой скор масштабируется в диапазон цвета, а не обрезается: иначе продукты
        # с одной и тремя красными добавками получили бы одинаковые 39.
        low, high = BANDS[overall]
        score = round(low + (high - low) * raw_score / 100)

    ordered = sorted([*reds, *yellows], key=lambda c: (c.risk is not Risk.RED, c.top_position))
    highlights = [
        {
            "kind": c.match.entry.kind.value,
            "id": c.match.entry.id,
            "key": c.match.entry.key,
            "risk": c.risk.value,
        }
        for c in ordered
    ]
    return Classification(score, overall, counts, coverage, highlights)


def _yellow_weight(comp: ScoredComponent) -> int:
    if comp.match.entry.kind is EntryKind.ADDITIVE or comp.top_position < MAJOR_POSITIONS:
        return YELLOW_PENALTY
    return YELLOW_MINOR_PENALTY
