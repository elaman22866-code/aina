import { getMeta, setMeta } from './db';

/** Недавние запросы поиска. Только на телефоне; «Удалить мои данные» стирает их вместе с историей. */
export const RECENT_QUERIES_KEY = 'search.recent';
const LIMIT = 6;

/** Свежий запрос — первым, без повторов (регистр не важен). */
export function withRecentQuery(list: string[], query: string): string[] {
  const text = query.trim().replace(/\s+/g, ' ');
  if (text.length < 2) return list;
  return [text, ...list.filter((item) => item.toLowerCase() !== text.toLowerCase())].slice(0, LIMIT);
}

export function parseRecentQueries(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, LIMIT) : [];
  } catch {
    return [];
  }
}

export async function loadRecentQueries(): Promise<string[]> {
  return parseRecentQueries(await getMeta(RECENT_QUERIES_KEY));
}

export async function saveRecentQueries(list: string[]): Promise<void> {
  await setMeta(RECENT_QUERIES_KEY, JSON.stringify(list));
}
