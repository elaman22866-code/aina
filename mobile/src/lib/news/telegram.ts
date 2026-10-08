import { decodeEntities } from '../catalog-queries';
import { parseRssDate } from './rss';

export type TelegramPost = {
  id: number;
  /** Ссылка на пост: `https://t.me/<канал>/<номер>` */
  link: string;
  /** Миллисекунды UTC; `null` — дату разобрать не удалось */
  publishedAt: number | null;
  /** Текст поста без разметки: абзацы — через перевод строки */
  text: string;
  /** Просмотры, как их пишет Telegram: «103», «1.2K» */
  views: string | null;
};

const MESSAGE = '<div class="tgme_widget_message_wrap';

/**
 * Посты публичного канала со страницы `t.me/s/<канал>`: её Telegram отдаёт без входа и ключей
 * (последние 20 постов). RSS у Telegram нет — разбираем разметку по её классам сами, как и RSS.
 */
export function parseTelegram(html: string): TelegramPost[] {
  const posts: TelegramPost[] = [];
  for (const block of html.split(MESSAGE).slice(1)) {
    const post = block.match(/data-post="([A-Za-z0-9_]+)\/(\d+)"/);
    if (!post) continue;
    // Только текст самого поста: у ответа есть ещё цитата (js-message_reply_text).
    const body = block.match(/<div class="tgme_widget_message_text js-message_text"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const date = block.match(/<time datetime="([^"]+)"/)?.[1];
    posts.push({
      id: Number(post[2]),
      link: `https://t.me/${post[1]}/${post[2]}`,
      publishedAt: date ? parseRssDate(date) : null,
      text: body ? plain(body) : '',
      views: block.match(/<span class="tgme_widget_message_views">([^<]+)<\/span>/)?.[1]?.trim() ?? null,
    });
  }
  return posts;
}

function plain(html: string): string {
  return decodeEntities(html.replace(/<br\s*\/?>/g, '\n').replace(/<[^>]+>/g, ''))
    .split('\n')
    .map((line) => line.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const TITLE_MAX = 140;
const EXCERPT_MAX = 220;
/** Предупреждение автора в начале постов («❌Использование материалов — только с согласия автора.») */
const NOTICE = /❌?\s*Использование материалов[^.\n]*\.?/g;
/** Эмодзи, стрелки и маркеры перед первым словом заголовка. Без \p{L}: Hermes его не понимает. */
const LEADING_MARKS = /^[^0-9A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі«"(]+/;
const BARE_LINK = /^https?:\/\/\S+$/;

/**
 * Заголовок и начало поста для ленты. Заголовок — первая строка (длинная — до конца первого
 * предложения), дальше — пара строк текста. Пост целиком не переносим: автор разрешает
 * использовать материалы только со своего согласия, поэтому полный текст читают в Telegram.
 * Пост без текста или из одной ссылки — не новость (`null`).
 */
export function postParts(text: string): { title: string; excerpt: string } | null {
  const lines = text
    .replace(NOTICE, '')
    .replace(/\*\*/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return null;

  let title = lines[0].replace(LEADING_MARKS, '').trim();
  let rest = lines.slice(1).join(' ');
  if (title.length > TITLE_MAX) {
    const end = sentenceEnd(title);
    if (end > 0 && end <= TITLE_MAX) {
      rest = `${title.slice(end).trim()} ${rest}`.trim();
      title = title.slice(0, end).trim();
    } else {
      rest = '';
      title = cut(title, TITLE_MAX);
    }
  }
  if (!title || BARE_LINK.test(title)) return null;
  return { title, excerpt: cut(rest, EXCERPT_MAX) };
}

/** Конец первого предложения: знак препинания и пробел после него; −1 — предложение одно. */
function sentenceEnd(text: string): number {
  for (let i = 0; i < text.length - 1; i++) {
    if ('.!?…'.includes(text[i]) && text[i + 1] === ' ') return i + 1;
  }
  return -1;
}

/** Обрезка по границе слова с многоточием. */
function cut(text: string, max: number): string {
  if (text.length <= max) return text;
  const space = text.lastIndexOf(' ', max);
  return `${text.slice(0, space > max / 2 ? space : max).replace(/[\s,;:—–-]+$/, '')}…`;
}
