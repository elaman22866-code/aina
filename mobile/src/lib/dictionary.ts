import { type Lang, SERVER_ENABLED } from '@/constants';

import bundled from '../../assets/dictionary.json';
import { Lexicon } from './analysis';
import { downloadedDictionaryRows, getMeta } from './db';
import type { DictionaryEntry, DictionaryExport } from './types';

// База добавок встроена в приложение (assets/dictionary.json, собирается
// backend/scripts/export_mobile_dictionary.py). С сервером её можно обновлять без выпуска версии.
export const BUNDLED_DICTIONARY = bundled as DictionaryExport;

// Названия ингредиентов и добавок уже переведены в словаре, поэтому в src/i18n их не дублируем.
const NAMES = new Map(
  [...BUNDLED_DICTIONARY.ingredients, ...BUNDLED_DICTIONARY.additives].map((entry) => [entry.key, entry.name]),
);

/** Название по ключу словаря («palm-oil» → «Масло пальмовое»). Нет в словаре — вернётся сам ключ. */
export function dictionaryName(key: string, lang: Lang): string {
  const name = NAMES.get(key);
  return name?.[lang] || name?.ru || name?.en || key;
}

let lexiconPromise: Promise<Lexicon> | null = null;

export function getLexicon(): Promise<Lexicon> {
  lexiconPromise ??= loadLexicon().catch((error) => {
    lexiconPromise = null;
    throw error;
  });
  return lexiconPromise;
}

/** Вызывается после скачивания нового словаря с сервера. */
export function invalidateLexicon(): void {
  lexiconPromise = null;
}

async function loadLexicon(): Promise<Lexicon> {
  const downloaded = SERVER_ENABLED ? await downloadedDictionary() : null;
  return Lexicon.fromExport(downloaded ?? BUNDLED_DICTIONARY);
}

async function downloadedDictionary(): Promise<Pick<DictionaryExport, 'version' | 'additives' | 'ingredients'> | null> {
  const version = await getMeta('dictionary_version');
  if (!version) return null;
  const rows = await downloadedDictionaryRows();
  if (!rows.length) return null;
  const pick = (kind: string) =>
    rows.filter((r) => r.kind === kind).map((r) => JSON.parse(r.entry_json) as DictionaryEntry);
  return { version, additives: pick('additive'), ingredients: pick('ingredient') };
}

/** Версия и размер словаря, по которому сейчас считается оценка. */
export async function dictionaryInfo(): Promise<{ version: string; count: number }> {
  const lexicon = await getLexicon();
  return { version: lexicon.version, count: lexicon.size };
}
