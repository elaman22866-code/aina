import { isKzOutlet, judgeNews, newsKey, type NewsTopic } from './filter';
import { parseRss } from './rss';
import type { NewsSource } from './sources';
import { parseTelegram, postParts } from './telegram';

export type NewsItem = {
  title: string;
  link: string;
  /** Издание: «Tengrinews», «Казинформ» */
  source: string;
  publishedAt: number;
  topic: NewsTopic;
  /** Пост канала Telegram: начало текста и подпись автора. Целиком пост читают в Telegram. */
  post?: NewsPost;
};

export type NewsPost = { excerpt: string; author: string; views: string | null };

/** Старше — уже не новость. Разборы эксперта устаревают не так быстро — их держим дольше. */
export const NEWS_MAX_AGE_DAYS = 45;
export const NEWS_POST_MAX_AGE_DAYS = 180;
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
 * Посты канала Telegram: только о еде (тот же `judgeNews` по заголовку и началу поста — у поста
 * есть текст, не один заголовок), без проверки страны — канал казахстанского эксперта.
 */
export function newsFromTelegram(source: NewsSource, html: string, now: number): NewsItem[] {
  const items: NewsItem[] = [];
  for (const post of parseTelegram(html)) {
    if (post.publishedAt === null || now - post.publishedAt > NEWS_POST_MAX_AGE_DAYS * DAY) continue;
    const parts = postParts(post.text);
    if (!parts) continue;
    // О еде ли пост — по началу текста; рубрика — по заголовку: в тексте «правильно» не делает разбор законом.
    if (!judgeNews(`${parts.title} ${post.text.slice(0, POST_JUDGE_CHARS)}`, true, true)) continue;
    const topic = judgeNews(parts.title, true, true) ?? 'safety';
    items.push({
      title: parts.title,
      link: post.link,
      source: source.name,
      publishedAt: Math.min(post.publishedAt, now),
      topic,
      post: { excerpt: parts.excerpt, author: source.author ?? source.name, views: post.views },
    });
  }
  return items;
}

/** Сколько начала поста читает отбор: дальше длинные разборы уходят в сторону от темы. */
const POST_JUDGE_CHARS = 600;
const maxAge = (item: NewsItem) => (item.post ? NEWS_POST_MAX_AGE_DAYS : NEWS_MAX_AGE_DAYS) * DAY;

/**
 * Одна лента из нескольких: свежие сверху, одна новость — один раз (её часто дают и издание,
 * и Google News), не старше 45 дней (посты эксперта — 180) и не больше 80 штук. Первым идёт более свежий список —
 * при совпадении остаётся его копия.
 */
export function mergeNews(lists: NewsItem[][], now: number): NewsItem[] {
  const seen = new Set<string>();
  const merged: NewsItem[] = [];
  for (const item of lists.flat()) {
    const key = newsKey(item.title);
    if (seen.has(key) || now - item.publishedAt > maxAge(item)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, NEWS_MAX_ITEMS);
}
