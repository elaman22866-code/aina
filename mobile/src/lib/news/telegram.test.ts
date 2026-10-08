import { newsFromTelegram } from './collect';
import type { NewsSource } from './sources';
import { parseTelegram, postParts } from './telegram';

const NOW = Date.UTC(2026, 9, 8, 6, 0, 0);
const CHANNEL: NewsSource = { id: 'q', name: 'Qaz Food Safety', url: '', kz: true, kind: 'telegram', author: 'Аутелеева Л.Т.' };

/** Разметка как у t.me/s/<канал>, тексты — свои. */
const message = (id: number, date: string, text: string, views = '120') => `
<div class="tgme_widget_message_wrap js-widget_message_wrap"><div class="tgme_widget_message text_not_supported_wrap js-widget_message" data-post="QazFoodSafety/${id}" data-view="x">
  <div class="tgme_widget_message_bubble">
    <div class="tgme_widget_message_text js-message_text" dir="auto">${text}</div>
    <div class="tgme_widget_message_footer compact js-message_footer"><div class="tgme_widget_message_info short js-message_info">
      <span class="tgme_widget_message_views">${views}</span><span class="copyonclick"><a class="tgme_widget_message_date" href="https://t.me/QazFoodSafety/${id}"><time datetime="${date}" class="time">11:07</time></a></span>
    </div></div>
  </div>
</div></div>`;

const page = [
  message(1, '2026-10-01T07:07:14+00:00', '❌Использование материалов — только с согласия автора.<br/><br/><b>**Домашние консервы и ботулизм**</b><br/>Вздутая крышка — повод выбросить банку, а не &quot;проверить на вкус&quot;.<br/>Подробности ниже.', '1.2K'),
  message(2, '2026-10-02T09:00:00+00:00', 'Сегодня отмечаем день учителя — спасибо студентам!'),
  message(3, '2026-10-03T09:00:00+00:00', 'https://example.kz/news/1'),
  message(4, '2026-10-04T09:00:00+00:00', '📌 Почему опасно размораживать курицу на столе. Бактерии успевают размножиться на поверхности, пока середина ещё во льду.'),
  message(5, '2026-01-01T09:00:00+00:00', 'Старый разбор: молоко из бочки без ветсанэкспертизы.'),
].join('\n');

describe('parseTelegram', () => {
  it('номер, ссылка, дата, просмотры и текст поста без разметки', () => {
    const [first] = parseTelegram(page);
    expect(first).toEqual({
      id: 1,
      link: 'https://t.me/QazFoodSafety/1',
      publishedAt: Date.UTC(2026, 9, 1, 7, 7, 14),
      text: '❌Использование материалов — только с согласия автора.\n\n**Домашние консервы и ботулизм**\nВздутая крышка — повод выбросить банку, а не "проверить на вкус".\nПодробности ниже.',
      views: '1.2K',
    });
    expect(parseTelegram(page)).toHaveLength(5);
  });
});

describe('postParts', () => {
  it('без предупреждения автора и звёздочек; заголовок — первая строка', () => {
    expect(postParts(parseTelegram(page)[0].text)).toEqual({
      title: 'Домашние консервы и ботулизм',
      excerpt: 'Вздутая крышка — повод выбросить банку, а не "проверить на вкус". Подробности ниже.',
    });
  });
  it('длинная первая строка — до конца первого предложения, эмодзи впереди снимаются', () => {
    const parts = postParts('📌 Почему опасно размораживать курицу на столе. Бактерии успевают размножиться на поверхности, пока середина ещё во льду, а потом попадают на руки и посуду.');
    expect(parts?.title).toBe('Почему опасно размораживать курицу на столе.');
    expect(parts?.excerpt.startsWith('Бактерии успевают')).toBe(true);
  });
  it('пост из одной ссылки или без текста — не новость', () => {
    expect(postParts('https://example.kz/news/1')).toBeNull();
    expect(postParts('')).toBeNull();
  });
  it('начало поста обрезается по слову с многоточием', () => {
    const parts = postParts(`Заголовок\n${'слово '.repeat(80)}`);
    expect(parts!.excerpt.length).toBeLessThanOrEqual(221);
    expect(parts!.excerpt.endsWith('слово…')).toBe(true);
  });
});

describe('newsFromTelegram', () => {
  it('только о еде и не старше 180 дней; рубрика, автор и просмотры', () => {
    const items = newsFromTelegram(CHANNEL, page, NOW);
    expect(items.map((item) => item.link)).toEqual(['https://t.me/QazFoodSafety/1', 'https://t.me/QazFoodSafety/4']);
    expect(items[0]).toMatchObject({
      title: 'Домашние консервы и ботулизм',
      source: 'Qaz Food Safety',
      topic: 'safety',
      post: { author: 'Аутелеева Л.Т.', views: '1.2K' },
    });
    // «Опасно» у эксперта — о еде, даже если слова «продукт» нет.
    expect(items[1].topic).toBe('safety');
  });
});
