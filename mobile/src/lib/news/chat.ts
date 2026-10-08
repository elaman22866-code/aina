import type { NewsItem } from './collect';

export type ChatRow =
  | {
      kind: 'message';
      item: NewsItem;
      /** Первая реплика группы — над ней имя источника */
      showName: boolean;
      /** Последняя реплика группы — у неё аватар и хвостик пузыря */
      showTail: boolean;
    }
  | { kind: 'day'; day: number };

/** Начало суток по времени телефона: у новостей одного дня одна плашка с датой. */
export function dayStart(at: number): number {
  const date = new Date(at);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

const sameGroup = (a: NewsItem, b: NewsItem | undefined) =>
  !!b && a.source === b.source && dayStart(a.publishedAt) === dayStart(b.publishedAt);

/**
 * Лента как чат в Telegram. Строки идут свежими первыми — список на экране перевёрнут, и свежие
 * оказываются внизу, у пальца. Плашка с датой стоит после последней новости дня, то есть на экране —
 * над ними. Подряд идущие новости одного источника за день — одна группа, как реплики одного
 * собеседника: имя над первой, аватар и хвостик у последней.
 */
export function chatRows(items: NewsItem[]): ChatRow[] {
  const sorted = [...items].sort((a, b) => b.publishedAt - a.publishedAt);
  const rows: ChatRow[] = [];
  sorted.forEach((item, index) => {
    const newer = sorted[index - 1];
    const older = sorted[index + 1];
    rows.push({ kind: 'message', item, showName: !sameGroup(item, older), showTail: !sameGroup(item, newer) });
    if (!older || dayStart(older.publishedAt) !== dayStart(item.publishedAt)) {
      rows.push({ kind: 'day', day: dayStart(item.publishedAt) });
    }
  });
  return rows;
}
