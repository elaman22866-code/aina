import { mergeNews, NEWS_MAX_AGE_DAYS, newsFromFeed, type NewsItem } from './collect';
import { parseRss, parseRssDate } from './rss';
import type { NewsSource } from './sources';

const NOW = Date.UTC(2026, 9, 7, 12, 0, 0);

const GOOGLE: NewsSource = { id: 'google', name: 'Google News', url: '', kz: false };
const TENGRI: NewsSource = { id: 'tengri', name: 'Tengrinews', url: '', kz: true };

const googleXml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Google News</title>
<item><title>Цены на сахар выросли в Алматы - Казинформ</title><link>https://news.google.com/rss/articles/a1?oc=5</link>
<pubDate>Tue, 07 Oct 2026 08:00:00 GMT</pubDate><source url="https://www.inform.kz">Казинформ</source></item>
<item><title>Россия нарастила экспорт молочной продукции - Газета</title><link>https://news.google.com/rss/articles/a2</link>
<pubDate>Tue, 07 Oct 2026 07:00:00 GMT</pubDate><source url="https://www.gazeta.ru">Газета</source></item>
</channel></rss>`;

const tengriXml = `<rss version="2.0"><channel><title>Tengrinews</title>
<item><title><![CDATA[Партию &quot;молочной&quot; продукции изъяли в Павлодаре]]></title>
<link>https://tengrinews.kz/news/1/</link><pubDate>Tue, 07 Oct 2026 14:30:00 +0500</pubDate></item>
<item><title>Цены на сахар выросли в Алматы</title><link>https://tengrinews.kz/news/2/</link>
<pubDate>Tue, 07 Oct 2026 13:00:00 +0500</pubDate></item>
<item><title>Курултай обсудит энергетику</title><link>https://tengrinews.kz/news/3/</link>
<pubDate>Tue, 07 Oct 2026 12:00:00 +0500</pubDate></item>
<item><title>Овощи подешевели в Астане</title><link>https://tengrinews.kz/news/4/</link>
<pubDate>Mon, 01 Jun 2026 10:00:00 +0500</pubDate></item>
</channel></rss>`;

describe('parseRssDate', () => {
  it('RFC 822 с поясом +0500 и GMT', () => {
    expect(parseRssDate('Tue, 07 Oct 2026 14:30:00 +0500')).toBe(Date.UTC(2026, 9, 7, 9, 30));
    expect(parseRssDate('Tue, 07 Oct 2026 08:00:00 GMT')).toBe(Date.UTC(2026, 9, 7, 8, 0));
    expect(parseRssDate('7 Oct 2026 08:00 GMT')).toBe(Date.UTC(2026, 9, 7, 8, 0));
  });
  it('ISO и мусор', () => {
    expect(parseRssDate('2026-10-07T08:00:00Z')).toBe(Date.UTC(2026, 9, 7, 8, 0));
    expect(parseRssDate('вчера')).toBeNull();
  });
});

describe('parseRss', () => {
  it('CDATA и сущности в заголовке превращаются в обычный текст', () => {
    const [first] = parseRss(tengriXml);
    expect(first.title).toBe('Партию "молочной" продукции изъяли в Павлодаре');
    expect(first.link).toBe('https://tengrinews.kz/news/1/');
    expect(first.source).toBeNull();
  });
  it('у Google News издание — из <source>', () => {
    expect(parseRss(googleXml)[0].source).toBe('Казинформ');
  });
});

describe('newsFromFeed', () => {
  it('Google News: издание отрезано от заголовка, чужая страна отброшена', () => {
    const items = newsFromFeed(GOOGLE, googleXml, NOW);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'Цены на сахар выросли в Алматы', source: 'Казинформ', topic: 'prices' });
  });
  it('лента издания: не про еду и старше 45 дней — отброшены', () => {
    const items = newsFromFeed(TENGRI, tengriXml, NOW);
    expect(items.map((i) => i.link)).toEqual(['https://tengrinews.kz/news/1/', 'https://tengrinews.kz/news/2/']);
    expect(items[0]).toMatchObject({ source: 'Tengrinews', topic: 'safety' });
  });
});

describe('mergeNews', () => {
  const item = (title: string, hoursAgo: number, source = 'A'): NewsItem => ({
    title,
    link: `https://example.kz/${encodeURIComponent(title)}`,
    source,
    publishedAt: NOW - hoursAgo * 3_600_000,
    topic: 'market',
  });

  it('одна новость из двух лент — один раз, копия из первого списка; свежие сверху', () => {
    const merged = mergeNews(
      [[item('Цены на сахар выросли в Алматы', 5, 'Tengrinews')], [item('Цены на сахар выросли в Алматы!', 4, 'Казинформ'), item('Хлеб подорожал', 1)]],
      NOW,
    );
    expect(merged.map((m) => [m.title, m.source])).toEqual([
      ['Хлеб подорожал', 'A'],
      ['Цены на сахар выросли в Алматы', 'Tengrinews'],
    ]);
  });

  it('старые новости из сохранённой ленты выпадают', () => {
    expect(mergeNews([[item('Старая новость о хлебе', (NEWS_MAX_AGE_DAYS + 1) * 24)]], NOW)).toEqual([]);
  });
});
