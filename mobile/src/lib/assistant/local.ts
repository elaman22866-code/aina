// Локальный режим ассистента: без нейросети, прямо на телефоне. Вопрос разбирается простыми
// правилами — штрихкод, код E-добавки, «без …», «халал», «на полке», «сравни», название товара —
// дальше работают те же инструменты, что и у нейросети, а ответ собирается из шаблонов.
//
// Правила сознательно простые: лучше честно сказать «не понял, что исключить», чем угадать.

import type { Lang } from '@/constants';

import { findECodes, normalizeText } from '../analysis/text';
import { normalizeBarcode } from '../barcode';
import type { Fit } from '../fit';
import { fitReasonText } from '../fit-text';
import { formatNumber } from '../format';
import type { ProductCard } from '../types';
import { wordsOf } from './resolve';
import { type MessageKey, tr } from './text';
import type { AssistantTools, ProductBrief, SearchArgs, SearchResult } from './tools';

export type Intent =
  | { kind: 'product'; barcode: string }
  | { kind: 'compare'; barcodes: string[] }
  | { kind: 'compare'; queries: string[] }
  | { kind: 'explain'; query: string }
  | { kind: 'search'; args: SearchArgs }
  | { kind: 'help' };

export type LocalAnswer = { text: string; products: ProductBrief[] };

// Числа «мало сахара/соли» — пороги маркировки «с низким содержанием» в ЕС (Регламент 1924/2006).
const LOW_SUGAR_G = 5;
const LOW_SALT_G = 0.3;

const COMPARE_RE = /сравн|салыстыр|compare|versus|(^|\s)vs(\s|$)|что лучше|какой лучше|қайсысы жақсы/;
const EXPLAIN_RE =
  /что такое|что это|что значит|расскажи (про|о)|чем (вреден|вредна|опасен|опасна)|вредн|опасн|деген не|дегеніміз не|туралы айт|what is|what's|tell me about|harmful|is it safe/;

type Flag = { re: RegExp; apply: (args: SearchArgs) => void };

// Флаги поиска. Выражения ищутся в нормализованном тексте (нижний регистр, ё → е).
const FLAGS: Flag[] = [
  { re: /халал|halal|адал/g, apply: (a) => (a.halal = true) },
  {
    re: /на полках?|в магазин\S*|в казахстан\S*|по казахстан\S*|в кз(?=\s|$)|сөреде\S*|дүкен\S*|қазақстанда\S*|on (the )?shelf|in kazakhstan|in stores?/g,
    apply: (a) => (a.onKzShelf = true),
  },
  {
    re: /(без|кроме) (моих|мои) аллерген\S*|подход\S* мне|мне можно|менің аллерген\S*|маған болатын|маған жарайтын|my allergens|safe for me|for me/g,
    apply: (a) => (a.excludeMyAllergens = true),
  },
  {
    re: /(мало|меньше|немного|низк\S*)( содержани\S*)? сахар\S*|аз қант\S*|қанты аз|low[- ]sugar|less sugar/g,
    apply: (a) => (a.maxSugar = LOW_SUGAR_G),
  },
  {
    re: /(мало|меньше|немного|низк\S*)( содержани\S*)? сол(и|ь)\S*|аз тұз\S*|тұзы аз|low[- ]salt|less salt/g,
    apply: (a) => (a.maxSalt = LOW_SALT_G),
  },
];

const GREETING = /^(привет|здравствуй\S*|добрый (день|вечер)|салем|сәлем|сәлеметсіз бе|hello|hi|hey)[\s!.,?]*$/;

// Слова, которые не описывают товар: их не ищем в названиях.
const STOP = new Set(
  (
    'найди найти найдите покажи покажите показать подбери подберите посоветуй посоветуйте хочу хотим нужен нужна нужно нужны ' +
    'какой какая какое какие каких есть ли мне нам пожалуйста товар товары товаров продукт продукты продуктов что где купить можно ' +
    'с со в во на и или для по из к у о об про а лучше самый самая самые полезный полезная полезные вкусный вкусная ' +
    'два две двух три пару пара несколько один одна ' +
    'маған бар ма ме ба бе қандай тап табу көрсет көрсетші керек өнім өнімдер тауар тауарлар және немесе үшін екі пайдалы ' +
    'find show me please a an the some any with and or for i want need is are there products product good healthy best two few'
  ).split(' '),
);

const EXCLUDE_AFTER = new Set(['без', 'without', 'no']);
const EXCLUDE_BEFORE = new Set(['жоқ', 'free']);
const KK_WITHOUT = /(сыз|сіз)$/;
const CONNECTORS = new Set(['и', 'или', 'а', 'также', 'және', 'немесе', 'мен', 'and', 'or']);

/**
 * Разбор вопроса. `judge` — насколько уверенно словарь понял термин (TermResolver.judge):
 * по нему решается, сколько слов после «без» относится к исключению («без пальмового масла» — два,
 * «без глютена хлеб» — одно, «хлеб» остаётся названием товара).
 */
export function parseQuestion(question: string, judge: Judge): Intent {
  const known = (term: string) => judge(term) !== null;
  const text = normalizeText(question);
  if (!text || GREETING.test(text)) return { kind: 'help' };

  const barcodes = [...new Set((text.match(/\d{8,14}/g) ?? []).map((raw) => normalizeBarcode(raw) ?? raw))];
  const compare = COMPARE_RE.test(text);
  if (barcodes.length >= 2) return { kind: 'compare', barcodes: barcodes.slice(0, 4) };
  if (barcodes.length === 1) return { kind: 'product', barcode: barcodes[0] };

  const args: SearchArgs = {
    query: '',
    halal: false,
    onKzShelf: false,
    exclude: [],
    excludeMyAllergens: false,
    maxSugar: null,
    maxSalt: null,
    limit: 5,
  };

  // Флаги вырезаются из текста, чтобы их слова не попали в название товара.
  let rest = text;
  for (const flag of FLAGS) {
    rest = rest.replace(flag.re, () => {
      flag.apply(args);
      return ' ';
    });
  }

  const words = wordsOf(rest);
  const kept: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (EXCLUDE_AFTER.has(word)) {
      // «без X и Y»: каждое исключение — одно или два слова, связки между ними пропускаем.
      let j = i + 1;
      while (j < words.length) {
        const take = pickTerm(words.slice(j, j + 2), judge);
        if (!take) break;
        args.exclude.push(take.term);
        j += take.used;
        if (!CONNECTORS.has(words[j]) || !words[j + 1]) break;
        j += 1;
      }
      i = j - 1;
      continue;
    }
    if (EXCLUDE_BEFORE.has(word) && kept.length) {
      // «пальма майы жоқ», «gluten free»: исключение стоит перед словом.
      const last = kept[kept.length - 1];
      const pair = kept.length >= 2 ? `${kept[kept.length - 2]} ${last}` : null;
      const [term, used] = pair && judge(pair) === 'exact' ? [pair, 2] : known(last) ? [last, 1] : pair && known(pair) ? [pair, 2] : [last, 1];
      kept.splice(kept.length - used, used);
      args.exclude.push(term);
      continue;
    }
    if (KK_WITHOUT.test(word) && word.length > 5) {
      // Казахское «-сыз/-сіз»: «қантсыз» — без сахара, «пальма майынсыз» — без пальмового масла.
      const base = word.replace(KK_WITHOUT, '');
      const prev = kept[kept.length - 1];
      if (prev && judge(`${prev} ${base}`) === 'exact') {
        kept.pop();
        args.exclude.push(`${prev} ${base}`);
        continue;
      }
      if (known(base)) {
        args.exclude.push(base);
        continue;
      }
      if (prev && known(`${prev} ${base}`)) {
        kept.pop();
        args.exclude.push(`${prev} ${base}`);
        continue;
      }
    }
    kept.push(word);
  }

  const notStop = (word: string) => !STOP.has(word) && !/^\d+$/.test(word);
  const productWords = kept.filter(notStop);
  const hasFilters =
    args.halal || args.onKzShelf || args.excludeMyAllergens || args.exclude.length > 0 || args.maxSugar != null || args.maxSalt != null;

  // «Что такое E621», «чем вреден глутамат натрия» — объяснение, если нет поиска товаров.
  const codes = findECodes(text);
  if (!hasFilters && !compare) {
    if (codes.length) return { kind: 'explain', query: codes[0] };
    if (EXPLAIN_RE.test(text)) {
      const subject = productWords.filter(
        (w) => !/^(такое|это|значит|расскажи|чем|вреден|вредна|опасен|опасна|деген|дегеніміз|туралы|айт|what|tell|about)$/.test(w),
      );
      const phrase = subject.join(' ');
      if (phrase && known(phrase)) return { kind: 'explain', query: phrase };
    }
  }

  if (compare) {
    // «что лучше: Рахат или Баян Сулу» — два запроса; «сравни два йогурта» — один, берём два лучших.
    // Делим по связкам до отсева служебных слов: «или» — тоже служебное.
    const parts: string[][] = [[]];
    for (const word of kept) {
      if (/^(или|немесе|or|vs|versus|и|мен|and)$/.test(word)) parts.push([]);
      else if (notStop(word) && !/^(сравн|салыстыр|compare|versus|vs)/.test(word)) parts[parts.length - 1].push(word);
    }
    const queries = parts.map((p) => p.join(' ')).filter(Boolean).slice(0, 2);
    if (queries.length) return { kind: 'compare', queries };
  }

  args.query = productWords.join(' ');
  if (!args.query && !hasFilters) return { kind: 'help' };
  return { kind: 'search', args };
}

export type Judge = (term: string) => 'exact' | 'fuzzy' | null;

/**
 * Одно или два слова исключения:
 * - два, если они целиком — название из словаря («palm oil», «пальма майы»);
 * - одно, если его хватает («без глютена хлеб» — «хлеб» остаётся названием товара);
 * - два, если узнаются только вместе («без пальмового масла»);
 * - второе без определения («без добавленного сахара» → «сахара»).
 */
function pickTerm(candidates: string[], judge: Judge): { term: string; used: number } | null {
  const [first, second] = candidates;
  if (!first || CONNECTORS.has(first)) return null;
  const pair = second && !CONNECTORS.has(second) ? `${first} ${second}` : null;
  if (pair && judge(pair) === 'exact') return { term: pair, used: 2 };
  if (judge(first)) return { term: first, used: 1 };
  if (pair && judge(pair)) return { term: pair, used: 2 };
  if (pair && judge(second)) return { term: second, used: 2 };
  // Не поняли — отдаём как есть: ответ честно скажет, что именно не распознано.
  return pair ? { term: pair, used: 2 } : { term: first, used: 1 };
}

// ---------------------------------------------------------------- ответ

export async function answerLocally(question: string, tools: AssistantTools, lang: Lang): Promise<LocalAnswer> {
  const t = (key: MessageKey, params?: Record<string, string | number>) => tr(lang, key, params);
  const intent = parseQuestion(question, (term) => tools.resolver.judge(term));

  switch (intent.kind) {
    case 'help':
      return { text: t('asstHelp'), products: [] };

    case 'explain': {
      const explained = tools.explain(intent.query);
      if (!explained) return { text: t('asstExplainUnknown', { query: intent.query }), products: [] };
      const { entry } = explained;
      const name = tools.resolver.entryName(entry);
      const title = entry.kind === 'additive' ? `${entry.key} — ${name}` : capitalize(name);
      const label = t(ITEM_RISK_KEY[entry.risk]);
      const reason = entry.rationale[lang] || entry.rationale.ru;
      return {
        text: [t('asstExplain', { title, label }), reason].filter(Boolean).join(' '),
        products: [],
      };
    }

    case 'product': {
      const found = await tools.getProduct(intent.barcode);
      if (!found) return { text: t('asstProductNotFound', { barcode: intent.barcode }), products: [] };
      return { text: productText(found.card, found.fit, tools, lang), products: [tools.briefOf(found.card)] };
    }

    case 'compare': {
      const cards: ProductCard[] = [];
      if ('barcodes' in intent) {
        const { found } = await tools.compare(intent.barcodes);
        cards.push(...found.map((f) => f.card));
      } else {
        const perQuery = intent.queries.length === 1 ? 2 : 1;
        for (const query of intent.queries) {
          // Сравнивать есть смысл товары с цифрами: у кого известны сахар, соль и оценка — те первыми.
          // Пищевая ценность в каталоге есть не у всех (у йогуртов — у каждого шестого), поэтому кандидатов 30.
          const result = await tools.search({ ...blankArgs(), query, limit: 30 });
          const ranked = [...result.products].sort((a, b) => richness(b) - richness(a));
          cards.push(...ranked.slice(0, perQuery));
        }
      }
      if (cards.length < 2) {
        return {
          text: cards.length ? t('asstCompareNeedTwo') : t('asstCompareNothing'),
          products: cards.map(tools.briefOf),
        };
      }
      return { text: compareText(cards, lang), products: cards.map(tools.briefOf) };
    }

    case 'search': {
      const result = await tools.search(intent.args);
      return { text: searchText(result, tools, lang), products: result.products.map(tools.briefOf) };
    }
  }
}

const ITEM_RISK_KEY = {
  green: 'itemRiskGreen',
  yellow: 'itemRiskYellow',
  red: 'itemRiskRed',
  unknown: 'itemRiskUnknown',
} as const satisfies Record<string, MessageKey>;

const RISK_KEY = {
  green: 'riskGreen',
  yellow: 'riskYellow',
  red: 'riskRed',
  unknown: 'riskUnknown',
} as const satisfies Record<string, MessageKey>;

const VERDICT_KEY = {
  ok: 'fitOk',
  caution: 'fitCaution',
  avoid: 'fitAvoid',
  unknown: 'fitUnknown',
} as const satisfies Record<string, MessageKey>;

function blankArgs(): SearchArgs {
  return {
    query: '',
    halal: false,
    onKzShelf: false,
    exclude: [],
    excludeMyAllergens: false,
    maxSugar: null,
    maxSalt: null,
    limit: 5,
  };
}

function searchText(result: SearchResult, tools: AssistantTools, lang: Lang): string {
  const t = (key: MessageKey, params?: Record<string, string | number>) => tr(lang, key, params);
  const { args } = result;
  const lines: string[] = [];

  const conditions: string[] = [];
  const excluded = result.exclusions.flatMap((e) => (e.resolved ? [e.resolved.label] : []));
  if (excluded.length) conditions.push(t('asstCondWithout', { list: excluded.join(', ') }));
  if (args.excludeMyAllergens) conditions.push(t('asstCondMyAllergens'));
  if (args.halal) conditions.push(t('asstCondHalal'));
  if (args.onKzShelf) conditions.push(t('asstCondShelf'));
  if (args.maxSugar != null) conditions.push(t('asstCondSugar', { value: formatNumber(args.maxSugar, lang) }));
  if (args.maxSalt != null) conditions.push(t('asstCondSalt', { value: formatNumber(args.maxSalt, lang) }));

  if (result.products.length) {
    lines.push(args.query ? t('asstFound', { query: args.query }) : t('asstFoundFilters'));
  } else {
    lines.push(args.query ? t('asstNothing', { query: args.query }) : t('asstNothingFilters'));
  }
  if (conditions.length) lines.push(t('asstConditions', { list: conditions.join(' · ') }));

  const unknown = result.exclusions.filter((e) => !e.resolved).map((e) => `«${e.term}»`);
  if (unknown.length) lines.push(t('asstNotUnderstood', { terms: unknown.join(', ') }));
  if (result.unverified) lines.push(t('asstUnverified', { count: result.unverified }));

  const allergy =
    args.excludeMyAllergens || result.exclusions.some((e) => e.resolved?.kind === 'allergen');
  if (allergy && result.products.length) lines.push(t('asstAllergyNote'));
  return lines.join('\n');
}

function productText(card: ProductCard, fit: Fit, tools: AssistantTools, lang: Lang): string {
  const t = (key: MessageKey, params?: Record<string, string | number>) => tr(lang, key, params);
  const lines = [card.name ?? card.barcode ?? ''];
  const score = card.classification.score != null ? t('asstScore', { score: card.classification.score }) : '';
  lines.push(t('asstRating', { label: t(RISK_KEY[card.classification.overall]), score }));

  const allergen = (code: string) => tools.resolver.allergenName(code);
  if (card.allergens.contains.length) lines.push(t('asstAllergens', { list: card.allergens.contains.map(allergen).join(', ') }));
  if (card.allergens.may_contain.length) lines.push(t('asstTraces', { list: card.allergens.may_contain.map(allergen).join(', ') }));

  if (fit.personalized) {
    const reasons = fit.reasons.slice(0, 3).map((r) => fitReasonText(r, lang, t, tools.itemName));
    lines.push(reasons.length ? `${t(VERDICT_KEY[fit.verdict])}: ${reasons.join('; ')}` : t(VERDICT_KEY[fit.verdict]));
  }
  if (card.allergens.contains.length || card.allergens.may_contain.length) lines.push(t('asstAllergyNote'));
  lines.push(t('asstOpenCard'));
  return lines.join('\n');
}

function compareText(cards: ProductCard[], lang: Lang): string {
  const t = (key: MessageKey, params?: Record<string, string | number>) => tr(lang, key, params);
  const num = (value: number) => formatNumber(value, lang);
  const lines = [t('asstCompareHeader')];

  for (const card of cards) {
    const n = card.facts?.nutriments;
    const facts = [
      card.classification.score != null ? t('asstFactScore', { value: card.classification.score }) : null,
      n?.sugars != null ? t('asstFactSugar', { value: num(n.sugars) }) : null,
      n?.salt != null ? t('asstFactSalt', { value: num(n.salt) }) : null,
      card.facts?.nutriscore ? t('asstFactNutri', { value: card.facts.nutriscore.toUpperCase() }) : null,
    ].filter(Boolean);
    lines.push(`• ${card.name ?? card.barcode}: ${facts.length ? facts.join(', ') : t('asstFactNoData')}`);
  }

  // Вывод — только там, где данные есть у всех: сравнивать с «нет данных» нечестно.
  const lowest = (pick: (c: ProductCard) => number | null | undefined) => {
    const values = cards.map((c) => ({ card: c, value: pick(c) }));
    if (values.some((v) => v.value == null)) return null;
    const sorted = [...values].sort((a, b) => a.value! - b.value!);
    return sorted[0].value! < sorted[1].value! ? sorted[0].card : null;
  };
  const lessSugar = lowest((c) => c.facts?.nutriments?.sugars);
  if (lessSugar) lines.push(t('asstLessSugar', { name: lessSugar.name ?? lessSugar.barcode ?? '' }));
  const lessSalt = lowest((c) => c.facts?.nutriments?.salt);
  if (lessSalt) lines.push(t('asstLessSalt', { name: lessSalt.name ?? lessSalt.barcode ?? '' }));
  const better = lowest((c) => (c.classification.score == null ? null : -c.classification.score));
  if (better) lines.push(t('asstBetterScore', { name: better.name ?? better.barcode ?? '' }));
  return lines.join('\n');
}

const capitalize = (text: string) => (text ? text[0].toUpperCase() + text.slice(1) : text);

const richness = (card: ProductCard) =>
  Number(card.facts?.nutriments?.sugars != null) +
  Number(card.facts?.nutriments?.salt != null) +
  Number(card.classification.score != null);
