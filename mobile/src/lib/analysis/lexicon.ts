// Порт backend/app/domain/lexicon.py: словарь добавок и ингредиентов в памяти.

import type { Risk } from '@/constants';

import type { DictionaryExport } from '../types';
import { normalizeText, wordBagKey, words } from './text';

export type EntryKind = 'additive' | 'ingredient';

export type DictEntry = {
  kind: EntryKind;
  id: number;
  /** Е-код для добавки, slug для ингредиента */
  key: string;
  name: Record<string, string>;
  risk: Risk;
  rationale: Record<string, string>;
  allergens: string[];
};

export function localized(values: Record<string, string>, lang: string): string | null {
  return values[lang] || values.ru || values.en || null;
}

export function localizedName(entry: DictEntry, lang: string): string {
  return localized(entry.name, lang) ?? entry.key;
}

/** Триграммы в стиле pg_trgm: по словам, с двумя пробелами в начале и одним в конце. */
export function trigrams(text: string): Set<string> {
  const grams = new Set<string>();
  for (const word of words(normalizeText(text))) {
    const padded = [...`  ${word} `];
    for (let i = 0; i < padded.length - 2; i++) grams.add(padded.slice(i, i + 3).join(''));
  }
  return grams;
}

export class Lexicon {
  private readonly byId = new Map<string, DictEntry>();
  private readonly byCode = new Map<string, DictEntry>();
  private readonly byAlias = new Map<string, DictEntry>();
  private readonly byBag = new Map<string, DictEntry>();
  private readonly aliasGrams = new Map<string, Set<string>>();
  private readonly gramIndex = new Map<string, Set<string>>();

  constructor(readonly version: string = 'dev') {}

  /** Порядок как в LexiconStore на сервере: сначала добавки, затем ингредиенты. */
  static fromExport(data: Pick<DictionaryExport, 'version' | 'additives' | 'ingredients'>): Lexicon {
    const lexicon = new Lexicon(data.version);
    for (const [kind, group] of [
      ['additive', data.additives],
      ['ingredient', data.ingredients],
    ] as const) {
      for (const item of group) {
        lexicon.addEntry(
          {
            kind,
            id: item.id,
            key: item.key,
            name: item.name,
            risk: item.risk,
            rationale: item.rationale,
            allergens: item.allergens,
          },
          item.aliases,
        );
      }
    }
    return lexicon;
  }

  addEntry(entry: DictEntry, aliases: Iterable<string> = []): void {
    this.byId.set(`${entry.kind}:${entry.id}`, entry);
    if (entry.kind === 'additive') this.byCode.set(entry.key.toUpperCase(), entry);
    const names = [...Object.values(entry.name), ...aliases];
    if (entry.kind === 'ingredient') names.push(entry.key.replaceAll('-', ' '));
    for (const alias of names) this.addAlias(alias, entry);
  }

  addAlias(alias: string, entry: DictEntry): void {
    const key = normalizeText(alias);
    if (!key) return;
    // Первая запись выигрывает: ручные синонимы загружаются раньше автоматических.
    if (!this.byAlias.has(key)) this.byAlias.set(key, entry);
    const bag = wordBagKey(key);
    if (!this.byBag.has(bag)) this.byBag.set(bag, entry);
    if (!this.aliasGrams.has(key)) {
      const grams = trigrams(key);
      this.aliasGrams.set(key, grams);
      for (const g of grams) {
        let keys = this.gramIndex.get(g);
        if (!keys) this.gramIndex.set(g, (keys = new Set()));
        keys.add(key);
      }
    }
  }

  byECode(code: string): DictEntry | null {
    let entry = this.byCode.get(code.toUpperCase());
    // E160a(ii) нет в словаре — берём родительский E160a.
    if (!entry && code.includes('(')) entry = this.byCode.get(code.split('(')[0].toUpperCase());
    return entry ?? null;
  }

  byAliasText(text: string): DictEntry | null {
    const key = normalizeText(text);
    return this.byAlias.get(key) ?? this.byBag.get(wordBagKey(key)) ?? null;
  }

  /** Лучшее совпадение по сходству триграмм (как similarity() в pg_trgm). */
  fuzzy(text: string, threshold: number): [DictEntry, number] | null {
    const grams = trigrams(text);
    if (!grams.size) return null;
    const candidates = new Set<string>();
    for (const g of grams) for (const key of this.gramIndex.get(g) ?? []) candidates.add(key);

    let bestKey: string | null = null;
    let bestScore = 0;
    for (const key of candidates) {
      const other = this.aliasGrams.get(key)!;
      let common = 0;
      for (const g of grams) if (other.has(g)) common++;
      const score = common / (grams.size + other.size - common);
      // При равном сходстве берём лексикографически меньший ключ, чтобы результат не зависел от порядка.
      if (score > bestScore || (score === bestScore && bestKey !== null && key < bestKey)) {
        bestKey = key;
        bestScore = score;
      }
    }
    if (bestKey === null || bestScore < threshold) return null;
    return [this.byAlias.get(bestKey)!, bestScore];
  }

  get(kind: EntryKind, id: number): DictEntry | null {
    return this.byId.get(`${kind}:${id}`) ?? null;
  }

  get size(): number {
    return this.byId.size;
  }
}
