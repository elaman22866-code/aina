import { decodeEntities } from '../catalog-queries';

export type RssItem = {
  title: string;
  link: string;
  /** Миллисекунды UTC; `null` — дату разобрать не удалось */
  publishedAt: number | null;
  /** Издание, если лента его называет (у Google News — `<source>`) */
  source: string | null;
};

const ITEM = /<item[\s>][\s\S]*?<\/item>/g;

/** Текст из тега: CDATA, сущности (`&quot;`, `&#171;`) и случайная разметка — в обычную строку. */
function text(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return decodeEntities(unwrapped)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block: string, name: string): string | null {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return match ? text(match[1]) : null;
}

/**
 * Элементы ленты RSS 2.0. Свой маленький разбор вместо XML-библиотеки: из ленты нужны четыре поля,
 * а новый пакет — лишний вес и риск для Expo Go. Без заголовка или ссылки элемент пропускается.
 */
export function parseRss(xml: string): RssItem[] {
  const items: RssItem[] = [];
  for (const match of xml.matchAll(ITEM)) {
    const block = match[0];
    const title = tag(block, 'title');
    const link = tag(block, 'link') || block.match(/<link[^>]+href="([^"]+)"/)?.[1] || null;
    if (!title || !link) continue;
    const date = tag(block, 'pubDate') ?? tag(block, 'dc:date');
    items.push({ title, link: decodeEntities(link), publishedAt: date ? parseRssDate(date) : null, source: tag(block, 'source') });
  }
  return items;
}

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};
const RFC822 = /(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([+-]\d{4}|[a-z]+)?/i;

/**
 * Дата из ленты: «Tue, 07 Oct 2026 15:04:00 +0500» (RFC 822) или ISO. Разбираем сами: `Date.parse`
 * в Hermes понимает не все варианты RFC 822, а казахстанские ленты пишут пояс как «+0500».
 */
export function parseRssDate(value: string): number | null {
  const match = value.match(RFC822);
  if (match) {
    const [, day, mon, year, hours, minutes, seconds, zone] = match;
    const month = MONTHS[mon.toLowerCase()];
    if (month === undefined) return null;
    let offset = 0;
    if (zone && /^[+-]\d{4}$/.test(zone)) {
      const sign = zone[0] === '-' ? -1 : 1;
      offset = sign * (Number(zone.slice(1, 3)) * 60 + Number(zone.slice(3, 5)));
    }
    return Date.UTC(Number(year), month, Number(day), Number(hours), Number(minutes), Number(seconds ?? 0)) - offset * 60_000;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(value.trim())) {
    const parsed = Date.parse(value.trim());
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}
