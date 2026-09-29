// Понимание слов из запроса: «пальмового масла» → ингредиент palm-oil, «глютена» → аллерген gluten,
// «E621» → добавка. Общее для инструментов ассистента и для локального режима без нейросети.
//
// Регулярные выражения — из явных классов букв (как в analysis/text.ts): \p{L} в Hermes работает
// не везде, а приложение должно понимать и кириллицу, и казахские буквы.

import { ALLERGEN_IMPLIES, type AllergenCode, type Lang } from '@/constants';

import type { Lexicon } from '../analysis';
import type { SearchTerms } from '../catalog-queries';
import { type DictEntry, localizedName } from '../analysis/lexicon';
import { findECodes, LETTERS, normalizeText } from '../analysis/text';
import { INGREDIENT_GROUPS } from '../fit';
import type { DictionaryExport } from '../types';
import { type MessageKey, tr } from './text';

const WORD_RE = new RegExp(`[0-9${LETTERS}]+`, 'g');

/** Слова строки в нижнем регистре, ё → е. Дефис и знаки препинания разделяют слова. */
export function wordsOf(text: string): string[] {
  return normalizeText(text).match(WORD_RE) ?? [];
}

// Окончания русских слов, от длинных к коротким: «колбасу» → «колбас», «йогурты» → «йогурт».
const RU_ENDINGS = [
  'ами', 'ями', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими',
  'ых', 'их', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ый', 'ий', 'ой', 'ей', 'ов', 'ев',
  'ам', 'ям', 'ах', 'ях', 'ом', 'ем', 'ую', 'юю',
  'а', 'я', 'ы', 'и', 'у', 'ю', 'е', 'о', 'ь',
];

// Казахский винительный падеж у слов без казахских букв: «йогуртты» → «йогурт», «пиццаны» → «пицца».
// Русское «йогурты» сюда не попадает: у него одно «т» перед «ы».
const kkAccusative = (w: string) => w.replace(/тты$/, 'т').replace(/([аеиоуыэюя])ны$/, '$1');

/**
 * Грубая основа слова для поиска по началу слова в FTS: окончание срезается, только если
 * основа остаётся не короче четырёх букв — «вода» не превращается в «вод» и не находит «водку».
 * Слова с казахскими буквами не трогаем: поиск по началу слова и так покрывает их суффиксы.
 */
export function stem(word: string): string {
  const w = normalizeText(word);
  if (/^[a-z]+$/.test(w)) return w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
  if (!/^[а-я]+$/.test(w)) return w;
  if (w.length >= 7 && kkAccusative(w) !== w) return kkAccusative(w);
  if (w.length >= 6) {
    for (const ending of RU_ENDINGS) {
      if (w.endsWith(ending) && w.length - ending.length >= 4) return w.slice(0, -ending.length);
    }
    return w;
  }
  // Короткие слова во множественном числе: «сыры» → «сыр», «соки» → «сок».
  return w.length >= 4 && /[ыи]$/.test(w) ? w.slice(0, -1) : w;
}

// Каталог почти весь на русском (казахские названия есть у 58 % товаров, английских нет вовсе),
// поэтому частые слова на казахском и английском ищутся заодно и по-русски.
// Ключ — начало слова: «шұжықтар» и «chocolates» находятся по «шұжық» и «chocolate».
const VOCABULARY: [string, string[]][] = [
  ['шұжық', ['колбас', 'сосиск']],
  ['сүт', ['молок', 'молоч']],
  ['ірімшік', ['сыр']],
  ['шырын', ['сок']],
  ['кәмпит', ['конфет']],
  ['балмұздақ', ['морожен']],
  ['шай', ['чай']],
  ['тауық', ['кур']],
  ['балық', ['рыб']],
  ['қант', ['сахар']],
  ['ботқа', ['каш']],
  ['кеспе', ['лапш']],
  ['chocolate', ['шоколад']],
  ['sausage', ['колбас', 'сосиск']],
  ['yogurt', ['йогурт']],
  ['yoghurt', ['йогурт']],
  ['milk', ['молок', 'молоч']],
  ['bread', ['хлеб']],
  ['cheese', ['сыр']],
  ['juice', ['сок']],
  ['cookie', ['печень']],
  ['biscuit', ['печень']],
  ['cand', ['конфет']],
  ['tea', ['чай']],
  ['coffee', ['кофе']],
  ['kefir', ['кефир']],
  ['butter', ['сливочн']],
  ['honey', ['мед']],
  ['pasta', ['макарон']],
  ['rice', ['рис']],
  ['cake', ['торт']],
  ['wafer', ['вафл']],
  ['chip', ['чипс']],
  ['sauce', ['соус']],
  ['ketchup', ['кетчуп']],
  ['mayonnaise', ['майонез']],
  ['meat', ['мяс']],
  ['chicken', ['кур']],
  ['fish', ['рыб']],
  ['nut', ['орех']],
  ['cereal', ['хлопь']],
  ['dumpling', ['пельмен']],
  ['noodle', ['лапш']],
  ['porridge', ['каш']],
];

/**
 * Слова товара → термины поиска: основа каждого слова и её русский перевод, если слово есть
 * в словарике. Нет слов — null (поиск только по фильтрам). Как искать — FTS5 на телефоне
 * или LIKE в браузере — решает каталог (catalog.ts).
 */
export function productTerms(query: string): SearchTerms | null {
  const groups: SearchTerms = [];
  const seen = new Set<string>();
  for (const word of wordsOf(query)) {
    const known = VOCABULARY.find(([key]) => word.startsWith(key));
    const base = known ? known[0] : stem(word);
    if (base.length < 2 || seen.has(base)) continue;
    seen.add(base);
    groups.push([base, ...(known?.[1] ?? [])]);
    if (groups.length === 6) break;
  }
  return groups.length ? groups : null;
}

// Начала слов, по которым узнаётся аллерген: «молочного» → milk, «жаңғақ» → tree_nuts.
// Порядок важен: арахис проверяется раньше орехов, «peanuts» не должен стать «nuts».
const ALLERGEN_STEMS: [AllergenCode, string[]][] = [
  ['gluten', ['глютен', 'клейковин', 'gluten']],
  ['lactose', ['лактоз', 'lactose']],
  ['milk', ['молок', 'молоч', 'сүт', 'milk', 'dairy']],
  ['eggs', ['яйц', 'яич', 'жұмыртқа', 'egg']],
  ['peanuts', ['арахис', 'жержаңғақ', 'peanut']],
  ['tree_nuts', ['орех', 'жаңғақ', 'nut']],
  ['soy', ['соя', 'сои', 'сою', 'соев', 'soy', 'soja']],
  ['sesame', ['кунжут', 'күнжіт', 'sesame']],
  ['fish', ['рыб', 'балық', 'fish']],
  ['crustaceans', ['ракообразн', 'креветк', 'краб', 'shrimp', 'crustacean']],
  ['molluscs', ['моллюск', 'кальмар', 'мидии', 'mollusc']],
  ['celery', ['сельдере', 'балдыркөк', 'celery']],
  ['mustard', ['горчиц', 'қыша', 'mustard']],
  ['lupin', ['люпин', 'lupin']],
  ['sulphites', ['сульфит', 'sulphite', 'sulfite']],
];

export function allergenIn(text: string): AllergenCode | null {
  const words = wordsOf(text);
  for (const [code, stems] of ALLERGEN_STEMS) {
    if (words.some((word) => stems.some((s) => word.startsWith(s)))) return code;
  }
  return null;
}

/** Аллергены вместе с подразумеваемыми: непереносимость лактозы — это и молочные продукты. */
export function withImplied(codes: AllergenCode[]): AllergenCode[] {
  return [...new Set(codes.flatMap((code) => [code, ...(ALLERGEN_IMPLIES[code] ?? [])]))];
}

/**
 * Что исключить. Для добавок и ингредиентов `keys` — ключи словаря («E621», «palm-oil»),
 * а также `*` (любая Е-добавка) и `E100-E199` (диапазон кодов: красители, консерванты…).
 */
export type Resolved =
  | { kind: 'allergen'; code: AllergenCode; label: string }
  | { kind: 'additive' | 'ingredient'; keys: string[]; label: string; entry: DictEntry | null };

// Группы добавок по диапазонам кодов — так их делит сама система E-номеров.
// «добавленного» не должно значить «добавки», поэтому основы — «добавк» и «добавок».
const ADDITIVE_GROUPS: { stems: string[]; key: string; label: MessageKey }[] = [
  { stems: ['красител', 'colour', 'color', 'бояғыш'], key: 'E100-E199', label: 'asstCatColors' },
  { stems: ['консервант', 'preservative'], key: 'E200-E299', label: 'asstCatPreservatives' },
  { stems: ['усилител', 'enhancer', 'күшейткіш'], key: 'E620-E650', label: 'asstCatEnhancers' },
  { stems: ['подсластител', 'сахарозаменит', 'sweetener', 'тәттілендіргіш'], key: 'E950-E969', label: 'asstCatSweeteners' },
  { stems: ['добавк', 'добавок', 'additive', 'қоспа'], key: '*', label: 'avoid_additives' },
];

/** Номер Е-кода: «E160a» → 160. */
export const eNumber = (code: string) => Number(/^E(\d+)/i.exec(code)?.[1] ?? NaN);

/** Подходит ли код добавки под ключ исключения: сам код, «*» или диапазон «E200-E299». */
export function additiveMatches(key: string, code: string): boolean {
  if (key === '*') return true;
  const range = /^E(\d+)-E(\d+)$/.exec(key);
  if (range) {
    const n = eNumber(code);
    return n >= Number(range[1]) && n <= Number(range[2]);
  }
  return key.toUpperCase() === code.toUpperCase();
}

/**
 * Порог нечёткого совпадения. «пальмового масла» ↔ «пальмовое масло» дают около 0,57,
 * «сахара» ↔ «сахар» — около 0,62; случайные слова обычно ниже 0,4.
 */
const FUZZY_THRESHOLD = 0.5;

/** Строка похожа на Е-код (латинская или кириллическая «е», затем цифры). */
const LOOKS_LIKE_CODE = /^[eе][\s-]*\d/;

export class TermResolver {
  private readonly allergenNames: Map<string, Record<string, string>>;

  constructor(
    private readonly lexicon: Lexicon,
    dictionary: Pick<DictionaryExport, 'allergens'>,
    private readonly lang: Lang,
  ) {
    this.allergenNames = new Map(dictionary.allergens.map((a) => [a.code, a.name]));
  }

  allergenName(code: string): string {
    const name = this.allergenNames.get(code);
    return name?.[this.lang] || name?.ru || code;
  }

  entryName(entry: DictEntry): string {
    return localizedName(entry, this.lang);
  }

  /**
   * Что пользователь хочет исключить: сначала Е-код, потом аллерген (он шире: «без молока» —
   * это и сыворотка, и сухое молоко), потом ингредиент или добавка из словаря.
   * null — не поняли; лучше честно сказать об этом, чем исключить не то.
   */
  resolve(term: string): Resolved | null {
    const text = normalizeText(term);
    if (!text) return null;

    const code = findECodes(term)[0];
    if (code) {
      const entry = this.lexicon.byECode(code);
      return {
        kind: 'additive',
        keys: [entry?.key ?? code],
        label: entry ? `${code} (${localizedName(entry, this.lang)})` : code,
        entry,
      };
    }

    // «E9999» похож на код, но такого нет: нечёткое сравнение приняло бы его за E999.
    if (LOOKS_LIKE_CODE.test(text)) return null;

    const words = wordsOf(text);
    const group = ADDITIVE_GROUPS.find((g) => words.some((word) => g.stems.some((s) => word.startsWith(s))));
    if (group) return { kind: 'additive', keys: [group.key], label: tr(this.lang, group.label), entry: null };

    const allergen = allergenIn(text);
    if (allergen) return { kind: 'allergen', code: allergen, label: this.allergenName(allergen) };

    const entry = this.lexicon.byAliasText(text) ?? this.lexicon.fuzzy(text, FUZZY_THRESHOLD)?.[0] ?? null;
    if (!entry) return null;
    return {
      kind: entry.kind,
      keys: [...(INGREDIENT_GROUPS[entry.key] ?? [entry.key])],
      label: entry.kind === 'additive' ? `${entry.key} (${localizedName(entry, this.lang)})` : localizedName(entry, this.lang),
      entry,
    };
  }

  /**
   * Насколько уверенно понят термин. exact — целиком совпал с кодом, группой добавок,
   * аллергеном из одного слова или названием в словаре; fuzzy — узнан по части или нечётко.
   * По этому разбор вопроса решает, сколько слов после «без» относится к исключению:
   * «palm oil» точнее, чем «palm», а «глютена хлеб» — не точнее, чем «глютена».
   */
  judge(term: string): 'exact' | 'fuzzy' | null {
    const text = normalizeText(term);
    if (!text) return null;
    const resolved = this.resolve(term);
    if (!resolved) return null;
    if (LOOKS_LIKE_CODE.test(text)) return 'exact';
    if (resolved.kind === 'allergen' || !resolved.entry) return wordsOf(text).length === 1 ? 'exact' : 'fuzzy';
    return this.lexicon.byAliasText(text) ? 'exact' : 'fuzzy';
  }

  /** Добавка или ингредиент по коду или названию — для объяснения «что такое …». */
  lookup(query: string): DictEntry | null {
    const code = findECodes(query)[0];
    if (code) return this.lexicon.byECode(code);
    const text = normalizeText(query);
    if (!text || LOOKS_LIKE_CODE.test(text)) return null;
    return this.lexicon.byAliasText(text) ?? this.lexicon.fuzzy(text, FUZZY_THRESHOLD)?.[0] ?? null;
  }
}
