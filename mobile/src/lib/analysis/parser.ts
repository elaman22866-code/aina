// Порт backend/app/domain/parser.py: сырой текст состава → дерево ингредиентов.

import { findECodes, fixLookalikes, normalizeText, stripChars, stripECodes, words, WORD_CHARS } from './text';

export const PARSER_VERSION = 2;

const PREFIX_RE = /^\s*(?:состав(?:\s+продукта)?|құрамы|ingredients?|ингредиенты)\s*[:\-–—]?\s*/i;

// С этих слов начинается текст, который уже не является списком ингредиентов.
const STOP_MARKERS = [
  'пищевая\\s+(?:и\\s+энергетическая\\s+)?ценность',
  'энергетическая\\s+ценность',
  'тағамдық\\s+(?:және\\s+энергетикалық\\s+)?құндылығы',
  'nutrition(?:al)?\\s+(?:facts|information|value)',
  'срок\\s+годности',
  'сақтау\\s+мерзімі',
  'хранить\\s+при',
  'условия\\s+хранения',
  'изготовитель',
  'өндіруші',
  'best\\s+before',
];
const STOP_RE = new RegExp(`(?:^|[\\s.;])(?:${STOP_MARKERS.join('|')})`, 'i');

const TRACES_SOURCE =
  '(?:может\\s+содержать(?:\\s+(?:следы|незначительное\\s+количество))?' +
  '|продукт\\s+может\\s+содержать' +
  '|құрамында\\s+.*?\\s+болуы\\s+мүмкін' +
  '|may\\s+contain(?:\\s+traces\\s+of)?)' +
  '\\s*[:\\-]?\\s*([^.]*)';

const PERCENT_SOURCE = '(?:не\\s+менее\\s+|min\\.?\\s*|кем\\s+дегенде\\s+)?(\\d+(?:[.,]\\d+)?)\\s*%';
const PERCENT_RE = new RegExp(PERCENT_SOURCE);
const PERCENT_FULL_RE = new RegExp(`^(?:${PERCENT_SOURCE})$`);
const PERCENT_ALL_RE = new RegExp(PERCENT_SOURCE, 'g');

const HYPHEN_BREAK_RE = new RegExp(`([${WORD_CHARS}])[-‐]\\s*\\n\\s*([${WORD_CHARS}])`, 'g');
const TOP_SEPARATORS = [',', ';'];
const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const CLOSE: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
// Внутри группы «регуляторы кислотности: лимонная кислота и цитрат натрия» союз разделяет элементы.
const CONJUNCTION_RE = /\s+(?:и|және|and)\s+/i;
const ITEM_EDGES = ' .\t';

export type ParsedIngredient = {
  rawToken: string;
  name: string;
  normalizedToken: string;
  position: number;
  functionLabel: string | null;
  percent: number | null;
  eCodes: string[];
  qualifier: string | null;
  children: ParsedIngredient[];
};

export type ParseResult = {
  ingredients: ParsedIngredient[];
  mayContain: string[];
  parserVersion: number;
};

export function parseIngredients(rawText: string): ParseResult {
  let text = (rawText ?? '').replace(HYPHEN_BREAK_RE, '$1$2');
  text = fixLookalikes(text.replaceAll('\n', ' '));
  text = text.replace(PREFIX_RE, '');

  const stop = text.search(STOP_RE);
  if (stop >= 0) text = text.slice(0, stop);

  const mayContain: string[] = [];
  for (const match of text.matchAll(new RegExp(TRACES_SOURCE, 'gi'))) {
    for (const part of splitTopLevel(match[1])) {
      const token = normalizeText(part);
      if (token) mayContain.push(token);
    }
  }
  text = text.replace(new RegExp(TRACES_SOURCE, 'gi'), '');

  return { ingredients: parseList(text), mayContain, parserVersion: PARSER_VERSION };
}

/** Делит по разделителям только вне скобок. Незакрытые скобки OCR не ломают разбор. */
export function splitTopLevel(text: string, separators: string[] = TOP_SEPARATORS): string[] {
  const parts: string[] = [];
  const stack: string[] = [];
  let buf = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch in OPEN) stack.push(ch);
    else if (ch in CLOSE && stack.length && stack[stack.length - 1] === CLOSE[ch]) stack.pop();
    const isDecimalComma = ch === ',' && i > 0 && i < text.length - 1 && isDigit(text[i - 1]) && isDigit(text[i + 1]);
    if (separators.includes(ch) && !stack.length && !isDecimalComma) {
      parts.push(buf);
      buf = '';
    } else {
      buf += ch;
    }
  }
  parts.push(buf);
  return parts.filter((p) => stripChars(p, ITEM_EDGES)).map((p) => p.trim());
}

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function parseList(text: string): ParsedIngredient[] {
  const items: ParsedIngredient[] = [];
  let groupLabel: string | null = null;

  for (const chunk of splitTopLevel(text)) {
    const [label, body] = splitLabel(chunk);
    let pieces: string[];
    if (label) {
      groupLabel = label;
      pieces = body.split(CONJUNCTION_RE);
    } else {
      pieces = [body];
      // Групповая метка переходит на следующие элементы, только если это явно добавки.
      if (groupLabel && !findECodes(body).length) groupLabel = null;
    }

    for (const piece of pieces) {
      const item = parseItem(piece, items.length);
      if (!item) continue;
      item.functionLabel = label || groupLabel;
      items.push(item);
    }
  }
  return items;
}

/** «эмульгаторы: E471» → ["эмульгаторы", "E471"]. Двоеточие внутри скобок не считается. */
function splitLabel(chunk: string): [string | null, string] {
  let depth = 0;
  for (let i = 0; i < chunk.length; i++) {
    const ch = chunk[i];
    if (ch in OPEN) depth += 1;
    else if (ch in CLOSE) depth = Math.max(depth - 1, 0);
    else if (ch === ':' && depth === 0) {
      const label = normalizeText(chunk.slice(0, i));
      if (label && words(label).length <= 4 && !findECodes(label).length) return [label, chunk.slice(i + 1)];
      break;
    }
  }
  return [null, chunk];
}

function parseItem(rawInput: string, position: number): ParsedIngredient | null {
  const raw = stripChars(rawInput, ITEM_EDGES);
  if (!raw) return null;

  let percent: number | null = null;
  const children: ParsedIngredient[] = [];
  const qualifiers: string[] = [];
  const eCodes: string[] = [];

  const outerParts: string[] = [];
  for (const [outer, inner] of splitParentheses(raw)) {
    outerParts.push(outer);
    if (inner === null) continue;
    const innerText = inner.trim();
    const innerPercent = PERCENT_FULL_RE.exec(innerText.trim());
    if (innerPercent) {
      percent = toFloat(innerPercent[1]);
    } else if (splitTopLevel(innerText).length > 1 || splitLabel(innerText)[0]) {
      children.push(...parseList(innerText));
    } else {
      eCodes.push(...findECodes(innerText));
      const rest = normalizeText(stripECodes(innerText).replace(PERCENT_ALL_RE, ' '));
      if (rest) qualifiers.push(rest);
    }
  }

  let outerText = outerParts.join(' ');
  if (percent === null) {
    const m = PERCENT_RE.exec(outerText);
    if (m) percent = toFloat(m[1]);
  }
  outerText = outerText.replace(PERCENT_ALL_RE, ' ');

  for (const code of findECodes(outerText)) {
    if (!eCodes.includes(code)) eCodes.unshift(code);
  }
  let name = normalizeText(stripECodes(outerText));

  if (!name && !eCodes.length && !children.length) return null;
  if (!name && qualifiers.length) {
    // «E330 (лимонная кислота)» — название пришло из скобок.
    name = qualifiers.shift()!;
  }

  const qualifier = qualifiers.join(' ') || null;
  const normalized = [name, qualifier].filter(Boolean).join(' ');
  return {
    rawToken: raw,
    name,
    normalizedToken: normalized || (eCodes[0] ?? ''),
    position,
    functionLabel: null,
    percent,
    eCodes,
    qualifier,
    children,
  };
}

/** Режет «глазурь (сахар, какао) 12%» на [["глазурь ", "сахар, какао"], [" 12%", null]]. */
function splitParentheses(text: string): [string, string | null][] {
  const result: [string, string | null][] = [];
  let buf = '';
  let inner = '';
  let depth = 0;
  for (const ch of text) {
    if (ch in OPEN) {
      if (depth === 0) {
        depth = 1;
        continue;
      }
      depth += 1;
    } else if (ch in CLOSE && depth) {
      depth -= 1;
      if (depth === 0) {
        result.push([buf, inner]);
        buf = '';
        inner = '';
        continue;
      }
    }
    if (depth) inner += ch;
    else buf += ch;
  }
  if (depth) {
    // Незакрытая скобка — считаем содержимое вложенным списком до конца строки.
    result.push([buf, inner]);
  } else if (buf) {
    result.push([buf, null]);
  }
  return result;
}

function toFloat(value: string): number {
  return Number(value.replace(',', '.'));
}

export function* walk(items: ParsedIngredient[]): Generator<ParsedIngredient> {
  for (const item of items) {
    yield item;
    yield* walk(item.children);
  }
}
