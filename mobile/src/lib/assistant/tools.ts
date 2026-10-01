// Инструменты ассистента. Выполняются на телефоне по каталогу в сборке — и когда вопрос разбирает
// нейросеть (она лишь просит вызвать инструмент, данные остаются здесь), и в локальном режиме.
//
// Правило честности то же, что в fit.ts: «без пальмового масла» значит «проверили состав
// и не нашли». Товар без состава или с плохо распознанным составом в такую выдачу не попадает —
// он считается отдельно, и ответ говорит, сколько таких пропущено.

import type { AllergenCode, Lang, Risk } from '@/constants';

import type { Lexicon } from '../analysis';
import type { DictEntry } from '../analysis/lexicon';
import { findECodes, normalizeText } from '../analysis/text';
import { normalizeBarcode } from '../barcode';
import { cardFromOff } from '../card';
import type { CatalogProduct } from '../catalog';
import type { SearchFilters, SearchTerms } from '../catalog-queries';
import { basisOf, type Fit, fitFor, type FitProfile, HIGH_PER_100G, readIngredients } from '../fit';
import { fitReasonText } from '../fit-text';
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
import type { DictionaryExport, ProductCard } from '../types';
import type { ToolSpec } from './protocol';
import { additiveMatches, productTerms, type Resolved, TermResolver, withImplied } from './resolve';
import { tr } from './text';

/** Доступ к каталогу. В приложении — expo-sqlite, в тестах — тот же SQL через SQLite из Node. */
export type CatalogPort = {
  /** `terms` — слова с вариантами (productTerms) или null: только фильтры */
  search(terms: SearchTerms | null, filters: SearchFilters, limit: number): Promise<CatalogProduct[]>;
  product(barcode: string): Promise<CatalogProduct | null>;
};

export type ToolContext = {
  lang: Lang;
  /** Аллергии, питание, «чего избегать» — для вердикта «подходит ли вам» и исключения своих аллергенов */
  profile: FitProfile;
  catalog: CatalogPort;
  lexicon: Lexicon;
  dictionary: DictionaryExport;
};

/** Товар для карточки в чате: по нажатию открывается экран товара. */
export type ProductBrief = { barcode: string; name: string | null; brand: string | null; risk: Risk; score: number | null };

export type SearchArgs = {
  query: string;
  halal: boolean;
  onKzShelf: boolean;
  exclude: string[];
  excludeMyAllergens: boolean;
  maxSugar: number | null;
  maxSalt: number | null;
  limit: number;
};

export type Exclusion = { term: string; resolved: Resolved | null };

export type SearchResult = {
  args: SearchArgs;
  exclusions: Exclusion[];
  /** Показываемые товары (не больше limit) */
  products: ProductCard[];
  /** Сколько подошло среди просмотренных */
  found: number;
  /** Пропущено: состав неизвестен или распознан меньше чем наполовину — исключение не проверить */
  unverified: number;
  /** Просмотрен предел кандидатов — подходящих может быть больше */
  more: boolean;
};

export type Explanation = { entry: DictEntry };

export type ToolOutcome = { content: string; isError: boolean; products: ProductBrief[] };

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;
// Сколько товаров разбирать, когда есть исключения: разбор состава — самая дорогая часть поиска.
const CANDIDATES = 150;
const INGREDIENTS_PREVIEW = 600;

// Описания — для модели, поэтому по-английски: так их надёжнее понимает любой провайдер.
// Ответ пользователю модель всё равно пишет на его языке (системный промпт функции).
export const TOOL_SPECS: ToolSpec[] = [
  {
    name: 'search_products',
    description:
      'Search the catalog of about 13,000 packaged foods sold in Kazakhstan by words from the product name, brand or manufacturer (the catalog is mostly in Russian), with optional filters. ' +
      'Returns up to `limit` products with key facts: rating (the app\'s traffic light for the ingredients: green = no concerns, yellow = questionable components, red = harmful components, unknown = composition missing or mostly unrecognised) and score 0-100 (higher is better). ' +
      'Exclusions are strict: a product is returned only if its ingredient list was checked and the excluded item was not found; products that cannot be checked are counted in `left_out_unverified`.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Product words, preferably in Russian, e.g. "шоколад", "колбаса", "йогурт". Empty string to browse by filters only.',
        },
        halal: { type: 'boolean', description: 'Only products marked halal.' },
        on_kz_shelf: { type: 'boolean', description: 'Only products seen on store shelves in Kazakhstan.' },
        exclude: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Ingredients, additives or allergens the product must not contain, e.g. ["пальмовое масло", "E621", "глютен"]. ' +
            'Groups work too: "добавки" (any E-additive), "красители", "консерванты", "усилители вкуса", "подсластители".',
        },
        exclude_my_allergens: {
          type: 'boolean',
          description: "Exclude the allergens saved in the user's profile. The phone applies the list; you do not see it.",
        },
        max_sugar_g: { type: 'number', description: 'Maximum sugars per 100 g.' },
        max_salt_g: { type: 'number', description: 'Maximum salt per 100 g.' },
        limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT, description: `How many products to return, default ${DEFAULT_LIMIT}.` },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_product',
    description:
      'Full catalog record of one product by barcode: ingredients, additives with the app\'s risk rating, allergens, nutrition per 100 g (with `high_in` by UK FSA thresholds), Nutri-Score, NOVA, halal, and `for_you` - the verdict for the user\'s saved profile (allergies, diet, things to avoid), if they have one.',
    input_schema: {
      type: 'object',
      properties: { barcode: { type: 'string', description: 'EAN-8/13 barcode from a tool result or the user.' } },
      required: ['barcode'],
      additionalProperties: false,
    },
  },
  {
    name: 'explain_additive',
    description:
      "Explain a food additive or ingredient from the app's database: its name, the app's risk rating (green = no concerns in the app's sources, yellow = some concerns or intake limits, red = significant concerns) and the reason with its source.",
    input_schema: {
      type: 'object',
      properties: { code: { type: 'string', description: 'E-code such as "E621", or a name such as "глутамат натрия" or "пальмовое масло".' } },
      required: ['code'],
      additionalProperties: false,
    },
  },
  {
    name: 'compare_products',
    description:
      'Side-by-side facts for 2-4 products by barcode: rating and score, additives, allergens, nutrition per 100 g, Nutri-Score, NOVA and `for_you`. Find the barcodes with search_products first.',
    input_schema: {
      type: 'object',
      properties: {
        barcodes: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 },
      },
      required: ['barcodes'],
      additionalProperties: false,
    },
  },
  {
    name: 'check_violations_registry',
    description:
      "Kazakhstan's registry of non-compliant food products (2025: 12 months, 2026: January-August; 3,793 records). " +
      "Give a producer name, or a barcode to check that product's producer and brand, or nothing to get the producers with the most records. " +
      'Returns producers with records per year, dangerous violations (microbiology, safety, counterfeit) and whether they are repeat offenders (3+ records in one year). ' +
      'Matching is by producer NAME only: never say that a particular product was found non-compliant.',
    input_schema: {
      type: 'object',
      properties: {
        producer: { type: 'string', description: 'Producer name as on the package, e.g. "Масло-Дел".' },
        barcode: { type: 'string', description: "Barcode of a product to check its producer and brand." },
      },
      additionalProperties: false,
    },
  },
];

// ---------------------------------------------------------------- разбор аргументов модели

const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const bool = (value: unknown) => value === true;
const num = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : null;
const strings = (value: unknown, maxItems: number) =>
  Array.isArray(value) ? value.map((v) => str(v, 80)).filter(Boolean).slice(0, maxItems) : [];

export function readSearchArgs(input: Record<string, unknown>): SearchArgs {
  return {
    query: str(input.query, 120),
    halal: bool(input.halal),
    onKzShelf: bool(input.on_kz_shelf),
    exclude: strings(input.exclude, 6),
    excludeMyAllergens: bool(input.exclude_my_allergens),
    maxSugar: num(input.max_sugar_g, 0, 100),
    maxSalt: num(input.max_salt_g, 0, 100),
    limit: Math.round(num(input.limit, 1, MAX_LIMIT) ?? DEFAULT_LIMIT),
  };
}

const barcodeOf = (raw: unknown) => {
  const text = str(raw, 32);
  return normalizeBarcode(text) ?? text.replace(/\D/g, '');
};

// ---------------------------------------------------------------- инструменты

export function createAssistantTools(ctx: ToolContext) {
  const resolver = new TermResolver(ctx.lexicon, ctx.dictionary, ctx.lang);
  const t = (key: Parameters<typeof tr>[1], params?: Record<string, string | number>) => tr(ctx.lang, key, params);

  // Для страховки по тексту: названия и синонимы ингредиентов словаря, как их пишут на упаковке.
  const aliases = new Map(
    ctx.dictionary.ingredients.map((entry) => [
      entry.key,
      [...Object.values(entry.name), ...entry.aliases].map(normalizeText).filter((alias) => alias.length >= 4),
    ]),
  );
  const names = new Map(
    [...ctx.dictionary.ingredients, ...ctx.dictionary.additives].map((entry) => [
      entry.key,
      entry.name[ctx.lang] || entry.name.ru || entry.key,
    ]),
  );
  const itemName = (key: string) => names.get(key) ?? key;

  const card = (product: CatalogProduct) => cardFromOff(product, ctx.lexicon, ctx.lang);

  /**
   * 'contains' — нашли исключённое; 'unverified' — проверить нельзя; 'free' — проверили, нет.
   * Найденное достоверно при любом покрытии, а «нет» требует полностью разобранного состава.
   */
  function check(item: ProductCard, allergens: AllergenCode[], keys: string[]): 'contains' | 'unverified' | 'free' {
    const present = new Set([...item.allergens.contains, ...item.allergens.may_contain]);
    if (allergens.some((code) => present.has(code))) return 'contains';

    const { keys: ingredients, additives } = readIngredients(item.ingredients);
    const text = normalizeText(item.ingredients_text ?? '');
    const codes = [...new Set([...additives.map((a) => a.key), ...findECodes(text)])];
    const found = keys.some(
      (key) =>
        ingredients.has(key) ||
        codes.some((code) => additiveMatches(key, code)) ||
        (aliases.get(key) ?? []).some((alias) => text.includes(alias)),
    );
    if (found) return 'contains';
    return basisOf(item) === 'full' ? 'free' : 'unverified';
  }

  async function search(args: SearchArgs): Promise<SearchResult> {
    const exclusions = args.exclude.map((term) => ({ term, resolved: resolver.resolve(term) }));
    const allergens = withImplied([
      ...exclusions.flatMap((e) => (e.resolved?.kind === 'allergen' ? [e.resolved.code] : [])),
      ...(args.excludeMyAllergens ? ctx.profile.allergens : []),
    ]);
    const keys = exclusions.flatMap((e) => (e.resolved && e.resolved.kind !== 'allergen' ? e.resolved.keys : []));
    const filters: SearchFilters = {
      halal: args.halal,
      onKzShelf: args.onKzShelf,
      maxSugar: args.maxSugar ?? undefined,
      maxSalt: args.maxSalt ?? undefined,
      // Грубый отсев ещё в SQL по разметке каталога; точная проверка — ниже, по разобранному составу.
      withoutAllergens: allergens,
    };
    const terms = productTerms(args.query);
    const limits = args.maxSugar != null || args.maxSalt != null;
    const strict = allergens.length > 0 || keys.length > 0 || limits;
    const scan = strict ? CANDIDATES : args.limit + 1;
    const candidates = await ctx.catalog.search(terms, filters, scan);

    const accepted: ProductCard[] = [];
    let unverified = 0;
    for (const product of candidates) {
      const item = card(product);
      // SQL пропускает товары без цифры сахара или соли; «не больше 5 г» о них сказать нельзя.
      const n = item.facts?.nutriments;
      if ((args.maxSugar != null && n?.sugars == null) || (args.maxSalt != null && n?.salt == null)) {
        unverified += 1;
        continue;
      }
      if (allergens.length || keys.length) {
        const verdict = check(item, allergens, keys);
        if (verdict === 'unverified') unverified += 1;
        if (verdict !== 'free') continue;
      }
      accepted.push(item);
    }
    return {
      args,
      exclusions,
      products: accepted.slice(0, args.limit),
      found: strict ? accepted.length : Math.min(accepted.length, args.limit),
      unverified,
      more: strict ? candidates.length === scan : candidates.length > args.limit,
    };
  }

  async function getProduct(barcode: string): Promise<{ card: ProductCard; fit: Fit } | null> {
    const product = await ctx.catalog.product(barcode);
    if (!product) return null;
    const item = card(product);
    return { card: item, fit: fitFor(ctx.profile, item) };
  }

  function explain(query: string): Explanation | null {
    const entry = resolver.lookup(query);
    return entry ? { entry } : null;
  }

  async function compare(barcodes: string[]) {
    const found: { card: ProductCard; fit: Fit }[] = [];
    const missing: string[] = [];
    for (const code of [...new Set(barcodes)].slice(0, 4)) {
      const product = await getProduct(code);
      if (product) found.push(product);
      else missing.push(code);
    }
    return { found, missing };
  }

  // ---------------------------------------------------------------- JSON для модели

  function briefJson(item: ProductCard) {
    const facts = item.facts;
    // Нет готовой NOVA — оценка по составу, как на карточке; модели помечаем, что это оценка.
    const estimate = facts?.novaGroup ? null : estimateNova(item.ingredients, item.classification.coverage);
    return compact({
      barcode: item.barcode,
      name: item.name,
      brand: item.brand,
      quantity: item.quantity,
      rating: item.classification.overall,
      score: item.classification.score,
      nutriscore: facts?.nutriscore?.toUpperCase(),
      nova: facts?.novaGroup ?? estimate?.group,
      nova_estimated_from_ingredients: estimate ? true : undefined,
      halal: facts?.isHalal || undefined,
      on_kz_shelf: facts?.onKzShelf || undefined,
      sugars_g: facts?.nutriments?.sugars,
      salt_g: facts?.nutriments?.salt,
    });
  }

  function detailJson(item: ProductCard, fit: Fit, withIngredients: boolean) {
    const { additives } = readIngredients(item.ingredients);
    const unique = [...new Map(additives.map((a) => [a.key, a])).values()];
    const n = item.facts?.nutriments;
    const text = item.ingredients_text?.trim();
    const highIn = n
      ? (['sugars', 'salt', 'saturatedFat', 'fat'] as const).filter((k) => n[k] != null && n[k]! > HIGH_PER_100G[k])
      : [];
    return compact({
      ...briefJson(item),
      ingredients: withIngredients
        ? text
          ? text.length > INGREDIENTS_PREVIEW
            ? `${text.slice(0, INGREDIENTS_PREVIEW)}…`
            : text
          : 'not listed in the catalog'
        : undefined,
      recognized_share: item.ingredients.length ? item.classification.coverage : undefined,
      additives: unique.length
        ? unique.map((a) => ({ code: a.key, name: itemName(a.key), risk: a.risk }))
        : undefined,
      allergens: compact({
        contains: item.allergens.contains.map((c) => resolver.allergenName(c)),
        may_contain: item.allergens.may_contain.map((c) => resolver.allergenName(c)),
      }),
      nutrition_per_100g: n
        ? compact({
            kcal: n.energyKcal,
            protein_g: n.proteins,
            fat_g: n.fat,
            saturated_fat_g: n.saturatedFat,
            carbs_g: n.carbohydrates,
            sugars_g: n.sugars,
            fiber_g: n.fiber,
            salt_g: n.salt,
          })
        : undefined,
      high_in: highIn.length ? highIn : undefined,
      halal_cert: item.facts?.halalCert,
      for_you: fit.personalized
        ? {
            verdict: fit.verdict,
            reasons: fit.reasons.map((r) => fitReasonText(r, ctx.lang, t, itemName)),
          }
        : undefined,
    });
  }

  const briefOf = (item: ProductCard): ProductBrief => ({
    barcode: item.barcode ?? '',
    name: item.name,
    brand: item.brand,
    risk: item.classification.overall,
    score: item.classification.score,
  });

  /** Вызов инструмента по просьбе модели. Ошибка аргументов — ответ с isError, а не исключение. */
  async function run(name: string, input: Record<string, unknown>): Promise<ToolOutcome> {
    const result = (value: unknown, products: ProductCard[] = [], isError = false): ToolOutcome => ({
      content: JSON.stringify(value),
      isError,
      products: products.map(briefOf),
    });

    switch (name) {
      case 'search_products': {
        const args = readSearchArgs(input);
        const anyFilter =
          args.halal || args.onKzShelf || args.exclude.length > 0 || args.excludeMyAllergens || args.maxSugar != null || args.maxSalt != null;
        if (!args.query && !anyFilter) {
          return result({ error: 'Give product words in `query` or at least one filter.' }, [], true);
        }
        const found = await search(args);
        return result(
          compact({
            query: args.query || undefined,
            conditions: compact({
              exclude: found.exclusions.flatMap((e) => (e.resolved ? [e.resolved.label] : [])),
              exclude_my_allergens: args.excludeMyAllergens || undefined,
              halal: args.halal || undefined,
              on_kz_shelf: args.onKzShelf || undefined,
              max_sugar_g: args.maxSugar ?? undefined,
              max_salt_g: args.maxSalt ?? undefined,
            }),
            not_understood: found.exclusions.filter((e) => !e.resolved).map((e) => e.term),
            found: found.found,
            more_possible: found.more || undefined,
            left_out_unverified: found.unverified || undefined,
            products: found.products.map(briefJson),
          }),
          found.products,
        );
      }
      case 'get_product': {
        const barcode = barcodeOf(input.barcode);
        const product = barcode ? await getProduct(barcode) : null;
        if (!product) return result({ found: false, barcode });
        return result({ found: true, ...detailJson(product.card, product.fit, true) }, [product.card]);
      }
      case 'explain_additive': {
        const query = str(input.code, 80);
        const explained = query ? explain(query) : null;
        if (!explained) return result({ found: false, query });
        const { entry } = explained;
        return result(
          compact({
            found: true,
            kind: entry.kind,
            code: entry.kind === 'additive' ? entry.key : undefined,
            name: resolver.entryName(entry),
            rating: entry.risk,
            reason: entry.rationale[ctx.lang] || entry.rationale.ru || undefined,
          }),
        );
      }
      case 'compare_products': {
        const barcodes = Array.isArray(input.barcodes) ? input.barcodes.map(barcodeOf).filter(Boolean) : [];
        if (barcodes.length < 2) return result({ error: 'Give 2-4 barcodes.' }, [], true);
        const { found, missing } = await compare(barcodes);
        return result(
          compact({
            products: found.map((p) => detailJson(p.card, p.fit, false)),
            not_found: missing.length ? missing : undefined,
          }),
          found.map((p) => p.card),
        );
      }
      case 'check_violations_registry': {
        const NOTE = 'Matched by producer or brand NAME only; this does not mean this exact product was non-compliant.';
        const barcode = input.barcode != null ? barcodeOf(input.barcode) : '';
        if (barcode) {
          const product = await getProduct(barcode);
          if (!product) return result({ found: false, barcode });
          const hits = summariesOf(findProducers(product.card.brand, product.card.facts?.manufacturer));
          return result(
            compact({
              product: product.card.name,
              in_registry: hits.length > 0,
              producers: hits.map(registryJson),
              note: hits.length ? NOTE : undefined,
            }),
            [product.card],
          );
        }
        const producer = str(input.producer, 120);
        if (producer) {
          const hits = searchProducers(producer);
          return result(
            compact({
              query: producer,
              in_registry: hits.length > 0,
              producers: hits.map(registryJson),
              note: hits.length ? NOTE : 'No producer with this name. The registry lists producers, not brands.',
            }),
          );
        }
        return result({ top_producers: topProducers(5).map(registryJson), repeat_offenders_total: repeatOffenderCount() });
      }
      default:
        return result({ error: `Unknown tool ${name}` }, [], true);
    }
  }

  return { run, search, getProduct, explain, compare, resolver, briefOf, itemName };
}

export type AssistantTools = ReturnType<typeof createAssistantTools>;

function summariesOf(ids: number[]): ProducerSummary[] {
  return ids.flatMap((id) => {
    const summary = producerSummary(id);
    return summary ? [summary] : [];
  });
}

/** Производитель реестра для модели: записи по годам, опасные, злостный ли. */
function registryJson(summary: ProducerSummary) {
  return compact({
    producer: producerName(summary.id),
    records: summary.records,
    records_by_year: Object.fromEntries(YEARS.map((year) => [year, summary.byYear[year] ?? 0])),
    dangerous: summary.dangerous || undefined,
    repeat_offender: summary.repeatOffender || undefined,
  });
}

/** Без пустых полей: каждое лишнее «null» в ответе инструмента — это токены и повод для домыслов. */
function compact<T extends Record<string, unknown>>(value: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === null || item === undefined || item === '') continue;
    if (Array.isArray(item) && item.length === 0) continue;
    if (typeof item === 'object' && !Array.isArray(item) && Object.keys(item).length === 0) continue;
    out[key] = item;
  }
  return out as Partial<T>;
}
