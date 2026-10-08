import { getMeta, setMeta } from '../db';
import { mergeNews, newsFromFeed, newsFromTelegram, type NewsItem } from './collect';
import { NEWS_SOURCES, type NewsSource } from './sources';

export { type ChatRow, chatRows, dayStart } from './chat';
export type { NewsItem } from './collect';
export type { NewsTopic } from './filter';

export type NewsFeed = {
  items: NewsItem[];
  /** Когда ленту последний раз удалось обновить; `null` — ни разу */
  fetchedAt: number | null;
  /** Ни один источник не ответил — показана сохранённая лента */
  offline: boolean;
  /** Почему не ответили источники (первая причина) — для разработки и сообщения о сбое */
  error?: string;
};

// v2 — новости с постами канала Telegram: прежний кэш без них не держим ни минуты.
const CACHE_KEY = 'news.v2';
const SEEN_KEY = 'news.seen';
const TIMEOUT_MS = 12_000;
/** Сохранённая лента свежее получаса — заново не грузим. */
export const NEWS_STALE_MS = 30 * 60 * 1000;

/** Лента с прошлого раза — показывается сразу, пока грузится новая, и без сети. */
export async function cachedNews(): Promise<NewsFeed | null> {
  try {
    const raw = await getMeta(CACHE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { items: NewsItem[]; fetchedAt: number };
    return { items: saved.items, fetchedAt: saved.fetchedAt, offline: false };
  } catch {
    return null;
  }
}

async function fetchFeed(source: NewsSource): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const accept = source.kind === 'telegram' ? 'text/html' : 'application/rss+xml, application/xml, text/xml';
    const response = await fetch(source.url, { signal: controller.signal, headers: { accept } });
    if (!response.ok) throw new Error(`${source.id}: HTTP ${response.status}`);
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Свежая лента: все источники параллельно, каждый — не дольше 12 секунд. Новости, которые
 * сейчас не пришли (издание не ответило), берём из сохранённой ленты — лента не «худеет»
 * от одного сбоя. Не ответил никто — сохранённая лента с пометкой `offline`.
 */
export function refreshNews(): Promise<NewsFeed> {
  // «Главная» и экран новостей могут попросить одновременно — грузим один раз.
  inflight ??= loadFresh().finally(() => {
    inflight = null;
  });
  return inflight;
}

let inflight: Promise<NewsFeed> | null = null;

/** Одна лента: загрузка и разбор. Сбой одного источника — не сбой ленты. */
async function loadSource(source: NewsSource, now: number): Promise<NewsItem[] | { error: string }> {
  try {
    const body = await fetchFeed(source);
    return source.kind === 'telegram' ? newsFromTelegram(source, body, now) : newsFromFeed(source, body, now);
  } catch (error) {
    const message = `${source.id}: ${error instanceof Error ? error.message : String(error)}`;
    if (__DEV__) console.warn(`[news] ${message}`);
    return { error: message };
  }
}

async function loadFresh(): Promise<NewsFeed> {
  const now = Date.now();
  const results = await Promise.all(NEWS_SOURCES.map((source) => loadSource(source, now)));
  const fresh = results.filter((result): result is NewsItem[] => Array.isArray(result));
  const saved = await cachedNews();
  if (fresh.length === 0) {
    const first = results.find((result) => !Array.isArray(result)) as { error: string } | undefined;
    return { items: saved?.items ?? [], fetchedAt: saved?.fetchedAt ?? null, offline: true, error: first?.error };
  }
  const items = mergeNews([...fresh, saved?.items ?? []], now);
  await setMeta(CACHE_KEY, JSON.stringify({ items, fetchedAt: now })).catch(() => {});
  if (__DEV__) console.log(`[news] ${fresh.length}/${NEWS_SOURCES.length} источников, ${items.length} новостей`);
  return { items, fetchedAt: now, offline: false };
}

/** Когда ленту открывали последний раз — от этого считаются непрочитанные на «Главной». */
export async function newsSeenAt(): Promise<number | null> {
  try {
    const at = Number(await getMeta(SEEN_KEY));
    return at > 0 ? at : null;
  } catch {
    return null;
  }
}

export async function markNewsSeen(at = Date.now()) {
  await setMeta(SEEN_KEY, String(at)).catch(() => {});
}
