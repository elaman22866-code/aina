// Степень переработки (NOVA) по составу — для товаров без готовой оценки Open Food Facts.
//
// NOVA (Monteiro и др.) делит продукты на 4 группы: 1 — необработанные, 2 — кулинарные ингредиенты
// (соль, сахар, масло), 3 — обработанные (к продукту добавлены соль, сахар, жир, консерванты),
// 4 — ультрапереработанные: в составе есть вещества, которых нет на домашней кухне (мальтодекстрин,
// глюкозный сироп, изоляты белка, гидрогенизированные жиры), или «косметические» добавки —
// ароматизаторы, красители, эмульгаторы, загустители, подсластители, усилители вкуса.
// Open Food Facts считает группу по тем же признакам; здесь — их перенос на наш разбор состава.
// Это оценка, и экран так и пишет. Группу 1 и 2 называем, только когда состав распознан почти
// целиком: «признаков нет» в нераспознанном составе ничего не доказывает.

import { flattenIngredients } from './ingredient-summary';
import type { Ingredient } from './types';

export type NovaGroup = 1 | 2 | 3 | 4;
export type NovaEstimate = {
  group: NovaGroup;
  /** Что решило группу: названия ингредиентов и добавок как в составе, без повторов */
  markers: string[];
};

/**
 * Ингредиенты словаря, которых нет на домашней кухне, — признак группы 4 (список NOVA: сиропы
 * глюкозы и фруктозы, мальтодекстрин, гидрогенизированные жиры, лактоза, казеин, клейковина).
 * Сок из концентрата и простая молочная сыворотка — не признаки: так считает и Open Food Facts.
 */
const ULTRA_KEYS = new Set([
  'glucose-fructose-syrup', 'glucose-syrup', 'dextrose', 'fructose', 'invert-sugar-syrup', 'maltodextrin',
  'hydrogenated-fat', 'margarine', 'lactose', 'casein', 'wheat-gluten', 'mechanically-separated-meat',
  'flavouring', 'natural-flavouring',
]);

/** Кулинарные ингредиенты: добавлены к продукту — группа 3, а сам продукт из одного такого — группа 2. */
const CULINARY_KEYS = new Set([
  'sugar', 'honey', 'salt', 'nitrite-curing-salt', 'butter', 'palm-oil', 'palm-kernel-oil', 'vegetable-fat',
  'vegetable-oil', 'sunflower-oil', 'rapeseed-oil', 'olive-oil', 'cocoa-butter', 'vinegar', 'starch',
]);
/** Сливки — кулинарный ингредиент, только когда товар из них и состоит; в молочном продукте — нет. */
const SINGLE_CULINARY_KEYS = new Set([...CULINARY_KEYS, 'cream']);

/** Соевый продукт — признак, только когда это белок (изолят, концентрат), а не соевая мука. */
const PROTEIN_WORDS = ['белок', 'белка', 'изолят', 'концентрат', 'текстурат', 'protein', 'isolate'];

/** Начала слов в названии ингредиента, которые выдают группу 4, даже если словарь его не знает. */
const ULTRA_WORDS = [
  'ароматизатор', 'ванилин', 'этилванилин', 'мальтодекстрин', 'декстроз', 'глюкоз', 'фруктоз', 'инвертн',
  'гидролиз', 'изолят', 'казеин', 'сывороточн', 'модифицированн', 'гидрогенизированн', 'переэтерифицированн',
  'заменител', 'глутамат', 'аспартам', 'сукралоз', 'ацесульфам', 'сахарин', 'цикламат', 'стевиозид',
  'краситель', 'красител', 'эмульгатор', 'загустител', 'стабилизатор', 'подсластител',
  'flavour', 'flavor', 'maltodextrin', 'dextrose', 'glucose', 'fructose', 'hydrolysed', 'hydrolyzed',
  'isolate', 'casein', 'hydrogenated', 'sweetener', 'emulsifier', 'thickener', 'stabiliser', 'stabilizer',
];

/** Подписи групп добавок перед двоеточием («эмульгатор: …») — по ним видно назначение. */
const ULTRA_LABELS = [
  'ароматизатор', 'краситель', 'красител', 'усилител', 'подсластител', 'сахарозаменител', 'эмульгатор',
  'загустител', 'стабилизатор', 'желирующ', 'гелеобразовател', 'глазировател', 'пеногасител',
  'влагоудерживающ', 'плавител', 'бояғыш', 'тұрақтандырғыш', 'қоюландырғыш', 'тәттілендіргіш', 'хош иіс',
  'flavour', 'flavor', 'colour', 'color', 'emulsifier', 'stabiliser', 'stabilizer', 'thickener', 'sweetener',
  'gelling', 'glazing',
];
const PROCESSED_LABELS = [
  'консервант', 'антиокислител', 'антиоксидант', 'регулятор кислотности', 'разрыхлител',
  'preservative', 'antioxidant', 'acidity regulator', 'raising agent',
];

/** Без этой доли распознанных ингредиентов группы 1–2 не называем. */
const MIN_COVERAGE_FOR_ABSENCE = 0.8;
/** Группу 3 при совсем плохо распознанном составе (чаще всего чужой язык) тоже не называем. */
const MIN_COVERAGE_FOR_PROCESSED = 0.5;

/** Группа по номеру добавки: назначение у Е-номеров разложено по сотням. */
export function additiveNova(key: string): NovaGroup | null {
  const m = /^E(\d{3,4})/.exec(key);
  if (!m) return null;
  const n = Number(m[1]);
  // E101 — витамин B2, E170 — кальций, E1510 — спирт: в составе это чаще обогащение или носитель.
  if (n === 101 || n === 170 || n === 1510) return null;
  if (n >= 100 && n <= 199) return 4; // красители
  if (n === 290) return null; // углекислый газ: газированная вода — не переработка
  if (n >= 200 && n <= 299) return 3; // консерванты
  if (n === 322) return 4; // лецитины — эмульгаторы
  if (n >= 300 && n <= 399) return 3; // антиокислители, регуляторы кислотности, фосфаты-разрыхлители
  if (n === 450) return 3; // дифосфаты — разрыхлитель в выпечке
  if (n >= 400 && n <= 499) return 4; // загустители, стабилизаторы, эмульгаторы, соли-плавители
  if (n >= 500 && n <= 599) return 3; // регуляторы кислотности, разрыхлители, антислёживатели
  if (n >= 600 && n <= 699) return 4; // усилители вкуса
  if (n >= 900 && n <= 909) return 4; // пеногасители, глазирователи
  if (n >= 950 && n <= 969) return 4; // подсластители
  if (n === 999) return 4; // пенообразователь
  if (n === 1200 || (n >= 1400 && n <= 1452)) return 4; // полидекстроза, модифицированные крахмалы
  if (n >= 1505 && n <= 1521) return 4; // носители и влагоудерживающие агенты
  return null; // газы для упаковки, ферменты и прочее — не признак
}

/** Слова названия: строчные буквы и цифры, без знаков. Без \b — Hermes не знает в нём кириллицу. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .replaceAll('ё', 'е')
    .split(/[^a-zа-я0-9әғқңөұүһі]+/u)
    .filter(Boolean);
}

type Found = { group: NovaGroup; marker: string };

/** Признаки одного ингредиента (без вложенных). */
function inspect(item: Ingredient): Found[] {
  const found: Found[] = [];
  const match = item.match;
  const shown = match ? (match.kind === 'additive' ? match.key : match.name) : item.text.trim();
  if (match?.kind === 'additive') {
    const group = additiveNova(match.key);
    if (group) found.push({ group, marker: shown });
  } else if (match?.kind === 'ingredient') {
    const name = words(item.name);
    if (match.key === 'soy-protein') {
      if (name.some((w) => PROTEIN_WORDS.some((p) => w.startsWith(p)))) found.push({ group: 4, marker: shown });
    } else if (ULTRA_KEYS.has(match.key)) found.push({ group: 4, marker: shown });
    else if (CULINARY_KEYS.has(match.key)) found.push({ group: 3, marker: shown });
  }
  if (!found.some((f) => f.group === 4) && words(item.name).some((w) => ULTRA_WORDS.some((u) => w.startsWith(u)))) {
    found.push({ group: 4, marker: shown });
  }
  // Подпись группы («стабилизатор: …») говорит о назначении добавки. Если под ней обычный продукт
  // (крахмал), словарь узнаёт его как ингредиент — тогда подпись не признак. Нечёткому совпадению
  // («натуральный» под «ароматизаторы:» похоже на «натуральный мёд») подпись важнее.
  const label = item.function_label?.toLowerCase().replaceAll('ё', 'е');
  if (label && !(match?.kind === 'ingredient' && match.method !== 'fuzzy')) {
    if (ULTRA_LABELS.some((l) => label.includes(l))) found.push({ group: 4, marker: label });
    else if (PROCESSED_LABELS.some((l) => label.includes(l))) found.push({ group: 3, marker: label });
  }
  return found;
}

/**
 * Оценка NOVA по разобранному составу. `coverage` — доля распознанных ингредиентов из классификации.
 * null — состав пуст или распознан слишком плохо, чтобы утверждать отсутствие признаков.
 */
export function estimateNova(ingredients: Ingredient[], coverage: number): NovaEstimate | null {
  if (!ingredients.length) return null;
  const found = flattenIngredients(ingredients).flatMap(inspect);
  const markers = (group: NovaGroup) => [...new Set(found.filter((f) => f.group === group).map((f) => f.marker))];

  if (found.some((f) => f.group === 4)) return { group: 4, markers: markers(4) };
  if (coverage < MIN_COVERAGE_FOR_ABSENCE && !found.length) return null;

  // Продукт из одного кулинарного ингредиента (масло, сахар, соль) — сам кулинарный ингредиент.
  const culinaryOnly =
    ingredients.length === 1 &&
    !ingredients[0].children.length &&
    ingredients[0].match?.kind === 'ingredient' &&
    SINGLE_CULINARY_KEYS.has(ingredients[0].match.key);
  if (culinaryOnly) return coverage >= MIN_COVERAGE_FOR_ABSENCE ? { group: 2, markers: markers(3) } : null;

  if (found.length) return coverage >= MIN_COVERAGE_FOR_PROCESSED ? { group: 3, markers: markers(3) } : null;
  return { group: 1, markers: [] };
}
