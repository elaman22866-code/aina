// Локальный режим ассистента: без нейросети, прямо на телефоне. Вопрос разбирается простыми
// правилами — штрихкод, код E-добавки, «без …», «халал», «на полке», «сравни», название товара,
// общий вопрос покупателя (Nutri-Score, «следы», нормы сахара), реестр нарушений — дальше работают
// те же инструменты, что и у нейросети, а ответ собирается из шаблонов.
//
// Правила сознательно простые: лучше честно сказать «не понял, что исключить», чем угадать.

import type { Lang } from '@/constants';

import { findECodes, normalizeText } from '../analysis/text';
import { normalizeBarcode } from '../barcode';
import type { Fit } from '../fit';
import { fitReasonText } from '../fit-text';
import { formatNumber } from '../format';
import { estimateNova } from '../nova';
import {
  findProducers,
  producerName,
  type ProducerSummary,
  producerSummary,
  repeatOffenderCount,
  searchProducers,
  topProducers,
  YEARS,
} from '../registry';
import type { ProductCard } from '../types';
import { wordsOf } from './resolve';
import { type MessageKey, tr, trCount } from './text';
import type { AssistantTools, ProductBrief, SearchArgs, SearchResult } from './tools';

/** Общие вопросы покупателя: ответ — справка из src/i18n, без поиска по каталогу. */
export type FaqTopic = 'nutriscore' | 'nova' | 'traces' | 'additives' | 'label' | 'sugar' | 'salt' | 'score' | 'halal';

export type Intent =
  | { kind: 'product'; barcode: string }
  | { kind: 'compare'; barcodes: string[] }
  | { kind: 'compare'; queries: string[] }
  | { kind: 'explain'; query: string }
  | { kind: 'search'; args: SearchArgs }
  | { kind: 'faq'; topic: FaqTopic }
  /** Реестр нарушений: по названию производителя, по штрихкоду товара или самые частые нарушители */
  | { kind: 'registry'; producer: string | null; barcode: string | null }
  | { kind: 'help' };

export type LocalAnswer = { text: string; products: ProductBrief[] };

// Числа «мало сахара/соли» — пороги маркировки «с низким содержанием» в ЕС (Регламент 1924/2006).
const LOW_SUGAR_G = 5;
const LOW_SALT_G = 0.3;

const COMPARE_RE = /сравн|салыстыр|compare|versus|(^|\s)vs(\s|$)|что лучше|какой лучше|қайсысы жақсы|which (one )?is better/;
const EXPLAIN_RE =
  /что такое|что это|что значит|расскажи (про|о)|чем (вреден|вредна|вредно|вредны|опасен|опасна)|вредн|опасн|зиян|деген не|дегеніміз не|туралы айт|what is|what's|tell me about|harmful|is it safe/;

// ---------------------------------------------------------------- общие вопросы

/** Признак вопроса «объясни», а не поиска товара: «что такое», «сколько», «как читать». */
const ASKS_RE =
  /что такое|что это|что (значит|значат|означает|означают)|зачем|почему|для чего|как (читать|прочитать|понять|понимать|разобраться|считается|считают|ставится|работает|определяется)|сколько|норм[аыу]|расскажи|объясни|деген не|дегеніміз|не үшін|қанша|қалай|what (is|are|does|do)|how (much|many|is|does|do|to)|explain|why/;
/** «Без …» — это поиск с исключением, даже если в нём есть слово из справки («йогурт без добавок»). */
const EXCLUSION_RE = /(^|\s)(без|without|жоқ)(\s|$)|сыз(\s|$)|сіз(\s|$)|free(\s|$)/;

const DAILY_RE = /(^|\s)(в день|в сутки|за день|день|сутки|күніне|тәулігіне|per day|a day|daily)(\s|$)|норм[аыу]/;

/** Темы справки: `short` — тему можно назвать одним словом («Nutri-Score?»), без «что такое». */
const FAQ_TOPICS: { topic: FaqTopic; matches: (text: string) => boolean; short?: boolean }[] = [
  { topic: 'nutriscore', short: true, matches: (s) => /nutri.?score|нутри.?скор/.test(s) },
  {
    topic: 'nova',
    short: true,
    matches: (s) =>
      /(^|\s)(nova|нова)(\s|$)|ультра.?(пере|о)?(работ|обработ)|ультра.?өңдел|степен\S* (пере|о)?(работ|обработ)|өңделу дәреже|ultra.?processed|processing level/.test(
        s,
      ),
  },
  { topic: 'traces', short: true, matches: (s) => /след(ы|ов|ами|ах)?(\s|$)|может содержать|іздер|ізі бар|may contain|traces?(\s|$)/.test(s) },
  {
    topic: 'label',
    matches: (s) =>
      /(читать|прочитать|понимать|понять|разобраться|разбирать|оқу|оқы|read)/.test(s) &&
      /(состав|этикетк|маркировк|упаковк|құрам|затбелгі|қаптама|label|ingredient)/.test(s),
  },
  { topic: 'sugar', matches: (s) => /сахар|қант|sugar/.test(s) && DAILY_RE.test(s) },
  { topic: 'salt', matches: (s) => /(^|\s)(соль|соли|солью|тұз|тұзды|salt)(\s|$)/.test(s) && DAILY_RE.test(s) },
  {
    topic: 'score',
    matches: (s) =>
      /(как|откуда|по каким|что (значит|означает)|қалай|how|what does)/.test(s) && /(оценк|светофор|балл|баға|score|rating)/.test(s),
  },
  { topic: 'additives', matches: (s) => /(е|e).?(код|добавк|номер)|добавк|қоспа|additive|e.?numbers?|e.?codes?/.test(s) },
  { topic: 'halal', matches: (s) => /халал|halal|адал/.test(s) },
];

/** Общий вопрос покупателя или null. Конкретный код («что такое E621») объясняет словарь, а не справка. */
export function faqTopic(text: string): FaqTopic | null {
  if (findECodes(text).length) return null;
  // Сверяем по одним словам: «в день?» со знаком вопроса — тоже «в день».
  const words = wordsOf(text);
  const plain = words.join(' ');
  if (EXCLUSION_RE.test(plain)) return null;
  const asks = ASKS_RE.test(plain);
  const short = words.length <= 3;
  return FAQ_TOPICS.find((f) => f.matches(plain) && (asks || (f.short && short)))?.topic ?? null;
}

// ---------------------------------------------------------------- реестр нарушений

const REGISTRY_RE = /нарушени|нарушител|наруша|реестр|злостн|бұзушы|бұзған|тізілім|violation|registry|offender|non.?complian/;
/**
 * Слова вопроса про реестр, которые не относятся к названию производителя. Начала слов — только
 * у явно общих корней («производителя», «компании»): «сам…» съел бы «Самарский завод».
 */
const REGISTRY_NOISE_STEMS = /^(производ|изготов|компан|фирм|бренд|предприят|өндіруш|кәсіпорын|producer|manufactur|compan|brand|провер|тексер|главн|основн)/;
const REGISTRY_NOISE = new Set(
  (
    'кто кім кімдер какие какой какая был была были было ли список списке тізім тізімі топ самые самый самая ' +
    'больше чаще часто всех все всего жүйелі ең көп who are is does do has have any the check list top worst most ' +
    'repeat of by in there'
  ).split(' '),
);

function registryIntent(text: string, barcodes: string[]): Intent | null {
  if (!REGISTRY_RE.test(text)) return null;
  if (barcodes.length) return { kind: 'registry', producer: null, barcode: barcodes[0] };
  const name = wordsOf(text).filter(
    (w) =>
      !REGISTRY_RE.test(w) && !REGISTRY_NOISE_STEMS.test(w) && !REGISTRY_NOISE.has(w) && !STOP.has(w) && !/^\d+$/.test(w),
  );
  return { kind: 'registry', producer: name.length ? name.join(' ') : null, barcode: null };
}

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
    'қайсысы жақсы ' +
    'find show me please a an the some any with and or for i want need is are there products product good healthy best two few ' +
    'which better'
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
  // «Нарушения у 4813186011434» — вопрос о производителе товара, а не о самом товаре.
  const registry = registryIntent(text, barcodes);
  if (registry) return registry;
  const compare = COMPARE_RE.test(text);
  if (barcodes.length >= 2) return { kind: 'compare', barcodes: barcodes.slice(0, 4) };
  if (barcodes.length === 1) return { kind: 'product', barcode: barcodes[0] };
  // Справка — раньше флагов поиска: «что такое халал» — вопрос, а «халал колбаса» — поиск.
  const topic = compare ? null : faqTopic(text);
  if (topic) return { kind: 'faq', topic };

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
        (w) =>
          !/^(такое|это|значит|расскажи|чем|вреден|вредна|вредно|вредны|опасен|опасна|опасно|опасны|полезен|полезна|полезно|полезны|деген|дегеніміз|не|зияны|зиян|туралы|айт|what|tell|about|harmful|safe|it)$/.test(
            w,
          ),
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

    case 'faq':
      return { text: t(FAQ_TEXT[intent.topic]), products: [] };

    case 'registry':
      return registryAnswer(intent, tools, lang);
  }
}

const FAQ_TEXT: Record<FaqTopic, MessageKey> = {
  nutriscore: 'asstFaqNutriscore',
  nova: 'asstFaqNova',
  traces: 'asstFaqTraces',
  additives: 'asstFaqAdditives',
  label: 'asstFaqLabel',
  sugar: 'asstFaqSugar',
  salt: 'asstFaqSalt',
  score: 'asstFaqScore',
  halal: 'asstFaqHalal',
};

/** «• ТОО «Масло-Дел» (Казахстан): 140 записей (2025 — 112, 2026 — 28), опасных — 56; злостный нарушитель.» */
function producerLine(summary: ProducerSummary, lang: Lang, bullet = '• '): string {
  const t = (key: MessageKey, params?: Record<string, string | number>) => tr(lang, key, params);
  const num = (value: number) => formatNumber(value, lang);
  const years = YEARS.map((year) => `${year} — ${num(summary.byYear[year] ?? 0)}`).join(', ');
  const parts = [`${trCount(lang, 'registryRecordsCount', summary.records, num(summary.records))} (${years})`];
  if (summary.dangerous) parts.push(t('asstRegDangerous', { count: num(summary.dangerous) }));
  const repeat = summary.repeatOffender ? `; ${t('asstRegRepeat')}` : '';
  return `${bullet}${producerName(summary.id)}: ${parts.join(', ')}${repeat}.`;
}

/** Совпадения производителя или бренда товара с реестром — так же, как плашка на карточке. */
function registryHits(card: ProductCard): ProducerSummary[] {
  return findProducers(card.brand, card.facts?.manufacturer).flatMap((id) => {
    const summary = producerSummary(id);
    return summary ? [summary] : [];
  });
}

async function registryAnswer(
  intent: Extract<Intent, { kind: 'registry' }>,
  tools: AssistantTools,
  lang: Lang,
): Promise<LocalAnswer> {
  const t = (key: MessageKey, params?: Record<string, string | number>) => tr(lang, key, params);

  if (intent.barcode) {
    const found = await tools.getProduct(intent.barcode);
    if (!found) return { text: t('asstProductNotFound', { barcode: intent.barcode }), products: [] };
    const hits = registryHits(found.card);
    const lines = [found.card.name ?? intent.barcode];
    if (hits.length) lines.push(t('asstRegFound'), ...hits.map((h) => producerLine(h, lang)), t('registryNoticeCaveat'), t('asstRegMore'));
    else lines.push(t('asstRegProductClean'));
    return { text: lines.join('\n'), products: [tools.briefOf(found.card)] };
  }

  if (intent.producer) {
    const hits = searchProducers(intent.producer);
    if (!hits.length) return { text: t('asstRegNotFound', { query: intent.producer }), products: [] };
    return { text: [t('asstRegFound'), ...hits.map((h) => producerLine(h, lang)), t('asstRegMore')].join('\n'), products: [] };
  }

  const top = topProducers(5);
  return {
    text: [
      t('asstRegTop'),
      ...top.map((h, i) => producerLine(h, lang, `${i + 1}. `)),
      t('asstRegSummary', { count: formatNumber(repeatOffenderCount(), lang) }),
      t('asstRegMore'),
    ].join('\n'),
    products: [],
  };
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
  const num = (value: number) => formatNumber(value, lang);
  const lines = [card.name ?? card.barcode ?? ''];
  const score = card.classification.score != null ? t('asstScore', { score: card.classification.score }) : '';
  lines.push(t('asstRating', { label: t(RISK_KEY[card.classification.overall]), score }));

  // Степень переработки: готовая от Open Food Facts или оценка по составу — с пометкой, как на карточке.
  const estimate = card.facts?.novaGroup ? null : estimateNova(card.ingredients, card.classification.coverage);
  const nova = card.facts?.novaGroup ?? estimate?.group;
  if (nova) {
    // Название группы посреди фразы — со строчной: «4 — ультраобработанный продукт».
    const name = t(`nova${nova}` as MessageKey);
    const label = name.charAt(0).toLowerCase() + name.slice(1);
    lines.push(t('asstNova', { group: nova, label, estimated: estimate ? t('asstNovaEstimated') : '' }));
  }
  if (card.facts?.nutriscore) lines.push(t('asstNutri', { grade: card.facts.nutriscore.toUpperCase() }));
  const n = card.facts?.nutriments;
  const per100 = [
    n?.sugars != null ? t('asstFactSugar', { value: num(n.sugars) }) : null,
    n?.salt != null ? t('asstFactSalt', { value: num(n.salt) }) : null,
  ].filter(Boolean);
  if (per100.length) lines.push(t('asstPer100', { list: per100.join(', ') }));

  const allergen = (code: string) => tools.resolver.allergenName(code);
  if (card.allergens.contains.length) lines.push(t('asstAllergens', { list: card.allergens.contains.map(allergen).join(', ') }));
  if (card.allergens.may_contain.length) lines.push(t('asstTraces', { list: card.allergens.may_contain.map(allergen).join(', ') }));

  if (fit.personalized) {
    const reasons = fit.reasons.slice(0, 3).map((r) => fitReasonText(r, lang, t, tools.itemName));
    lines.push(reasons.length ? `${t(VERDICT_KEY[fit.verdict])}: ${reasons.join('; ')}` : t(VERDICT_KEY[fit.verdict]));
  }

  // Производитель или бренд совпадает с реестром нарушений — говорим, что совпало название, а не товар.
  const hits = registryHits(card);
  if (hits.length) {
    const list = hits.map((h) => `${producerName(h.id)} — ${trCount(lang, 'registryRecordsCount', h.records, num(h.records))}`);
    lines.push(t('asstRegProductHit', { list: list.join('; ') }), t('registryNoticeCaveat'));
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
