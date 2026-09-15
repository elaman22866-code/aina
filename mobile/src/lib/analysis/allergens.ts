// Порт backend/app/domain/allergens.py: аллергены по словам в тексте ингредиента.
// Ложное срабатывание здесь безопаснее пропуска.

import { WORD_CHARS } from './text';

// Шаблоны переписаны из Python дословно; \b заменяется ниже на эквивалент для кириллицы.
const PATTERNS: Record<string, [string, string | null]> = {
  gluten: [
    String.raw`пшени|ржан|\bрож[ьи]\b|ячмен|\bовс|солод|глютен|клейковин|\bманн|спельт|полб|бидай|арпа|сұлы` +
      String.raw`|wheat|barley|\brye\b|\boats?\b|malt|gluten|spelt`,
    String.raw`гречн|безглютен|gluten[- ]free`,
  ],
  milk: [
    String.raw`молок|молоч|сливк|сливоч|сыворот|казеин|лактоз|\bсыр(?:\b|н|а\b|ом\b)|творог|сметан|йогурт|кефир` +
      String.raw`|\bсүт|кілегей|ірімшік|сарысу|milk|lactose|cream|butter|cheese|whey|casein|yogh?urt`,
    String.raw`кислот|лактат|кокос|соев|миндал|рисов|овсян|coconut|peanut butter|cocoa butter|shea|lactic`,
  ],
  lactose: [String.raw`лактоз|молочн[${WORD_CHARS}]* сахар|lactose`, null],
  eggs: [String.raw`яйц|яич|меланж|желток|жұмыртқа|лизоцим|\beggs?\b|lysozyme`, null],
  soy: [String.raw`\bсоев|\bсоя\b|\bсои\b|\bсою\b|тофу|\bsoy|soja`, null],
  peanuts: [String.raw`арахис|жержаңғақ|peanut`, null],
  tree_nuts: [
    String.raw`\bорех|фундук|миндал|кешью|фисташ|пекан|макадами|жаңғақ|бадам` +
      String.raw`|\bnuts?\b|hazelnut|almond|cashew|pistachio|walnut|pecan|macadamia`,
    String.raw`мускат|кокос|nutmeg|coconut`,
  ],
  sesame: [String.raw`кунжут|күнжіт|тахин|sesame|tahini`, null],
  mustard: [String.raw`горчиц|қыша|mustard`, null],
  celery: [String.raw`сельдере|балдыркөк|celery|celeriac`, null],
  fish: [String.raw`\bрыб|балық|анчоус|тунец|лосос|сельд|скумбри|\bfish|anchov|tuna|salmon`, null],
  crustaceans: [
    String.raw`креветк|краб|омар|лобстер|лангуст|ракообразн|шаянтәрізді|shrimp|prawn|crab|lobster|crustacean`,
    null,
  ],
  molluscs: [String.raw`кальмар|мид[ийя]|устриц|осьминог|моллюск|squid|mussel|oyster|octopus|mollus`, null],
  lupin: [String.raw`люпин|lupin`, null],
  sulphites: [String.raw`сульфит|диоксид[${WORD_CHARS}]* серы|сернист|sulphite|sulfite|sulphur dioxide|sulfur dioxide`, null],
};

// \b в JavaScript знает только латинские буквы. Точный эквивалент Unicode-границы слова:
// позиция, где слева буква, а справа нет, или наоборот.
const W = `[${WORD_CHARS}]`;
const BOUNDARY = `(?:(?<=${W})(?!${W})|(?<!${W})(?=${W}))`;
const compile = (source: string) => new RegExp(source.replaceAll('\\b', BOUNDARY));

const COMPILED = Object.entries(PATTERNS).map(
  ([code, [include, exclude]]) => [code, compile(include), exclude ? compile(exclude) : null] as const,
);

export function allergensInText(normalized: string): string[] {
  return COMPILED.filter(([, include, exclude]) => include.test(normalized) && !exclude?.test(normalized)).map(
    ([code]) => code,
  );
}
