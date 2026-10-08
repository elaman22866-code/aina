export type NewsSource = {
  id: string;
  /** Название для подписи «Источник»; у Google News издание берётся из самой новости */
  name: string;
  url: string;
  /** Казахстанское издание: «Казахстан» в заголовке для отбора не нужен */
  kz: boolean;
  /** `telegram` — публичный канал: страница `t.me/s/<канал>` вместо RSS. По умолчанию RSS. */
  kind?: 'rss' | 'telegram';
  /** Подпись автора под постами канала */
  author?: string;
};

const googleNews = (query: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=ru&gl=KZ&ceid=KZ:ru`;

/**
 * Откуда берём новости. Google News — поиск по всем изданиям Казахстана (два запроса: безопасность
 * и продукты в целом), остальное — общие ленты крупных изданий; лишнее отсекает `judgeNews`.
 * Все ленты открытые, без ключей; проверено 07.10.2026. Ленты Zakon.kz, Informburo, Kapital и Vlast
 * не отвечают (404/403) — их новости приходят через Google News.
 *
 * Qaz Food Safety — канал эксперта по пищевой безопасности Лауры Аутелеевой (PhD); из него берём
 * разборы о еде, а не всё подряд (поздравления и учёбу отсекает тот же `judgeNews`). Проверено 08.10.2026.
 */
export const NEWS_SOURCES: NewsSource[] = [
  {
    id: 'google-safety',
    name: 'Google News',
    url: googleNews(
      '(отравление OR "кишечной инфекцией" OR изъяли OR фальсификат OR некачественной OR санэпидконтроль OR ботулизм) Казахстан when:30d',
    ),
    kz: false,
  },
  {
    id: 'google-food',
    name: 'Google News',
    url: googleNews(
      '("пищевой продукции" OR "продукты питания" OR "пищевых продуктов" OR "цены на продукты" OR "молочной продукции" OR "мясной продукции" OR продовольствие) Казахстан when:30d',
    ),
    kz: false,
  },
  { id: 'tengri', name: 'Tengrinews', url: 'https://tengrinews.kz/news.rss', kz: true },
  { id: 'kazinform', name: 'Kazinform', url: 'https://www.inform.kz/rss/rus.xml', kz: true },
  { id: 'nur', name: 'NUR.KZ', url: 'https://www.nur.kz/rss/all.rss', kz: true },
  { id: 'kursiv', name: 'Kursiv', url: 'https://kz.kursiv.media/feed/', kz: true },
  { id: 'inbusiness', name: 'Inbusiness.kz', url: 'https://inbusiness.kz/ru/rss', kz: true },
  { id: 'orda', name: 'Orda.kz', url: 'https://orda.kz/feed/', kz: true },
  {
    id: 'qazfoodsafety',
    name: 'Qaz Food Safety',
    url: 'https://t.me/s/QazFoodSafety',
    kz: true,
    kind: 'telegram',
    author: 'Аутелеева Л.Т.',
  },
];
