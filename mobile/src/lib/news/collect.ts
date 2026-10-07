import { isKzOutlet, judgeNews, newsKey, type NewsTopic } from './filter';
import { parseRss } from './rss';
import type { NewsSource } from './sources';

export type NewsItem = {
  title: string;
  link: string;
  /** Издание: «Tengrinews», «Казинформ» */
  source: string;
  publishedAt: number;
  topic: NewsTopic;
};

/** Старше — уже не новость. */
export const NEWS_MAX_AGE_DAYS = 45;
export const NEWS_MAX_ITEMS = 80;
const DAY = 24 * 60 * 60 * 1000;

/** Новости из одной ленты: разбор, отбор, издание. Без даты — не берём: не с чем сортировать. */
export function newsFromFeed(source: NewsSource, xml: string, now: number): NewsItem[] {
  const items: NewsItem[] = [];
  for (const item of parseRss(xml)) {
    if (item.publishedAt === null || now - item.publishedAt > NEWS_MAX_AGE_DAYS * DAY) continue;
    const outlet = item.source ?? source.name;
    // Google News дописывает издание в конец заголовка: «… молочной продукции - Казинформ».
    const title = item.source && item.title.endsWith(` - ${item.source}`)
      ? item.title.slice(0, -(item.source.length + 3)).trim()
      : item.title;
    const topic = judgeNews(title, source.kz || (item.source !== null && isKzOutlet(item.source)));
    if (!topic) continue;
    items.push({ title, link: item.link, source: outlet, publishedAt: Math.min(item.publishedAt, now), topic });
  }
  return items;
}

/**
 * Одна лента из нескольких: свежие сверху, одна новость — один раз (её часто дают и издание,
 * и Google News), не старше 45 дней и не больше 80 штук. Первым идёт более свежий список —
 * при совпадении остаётся его копия.
 */
export function mergeNews(lists: NewsItem[][], now: number): NewsItem[] {
  const seen = new Set<string>();
  const merged: NewsItem[] = [];
  for (const item of lists.flat()) {
    const key = newsKey(item.title);
    if (seen.has(key) || now - item.publishedAt > NEWS_MAX_AGE_DAYS * DAY) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, NEWS_MAX_ITEMS);
}
