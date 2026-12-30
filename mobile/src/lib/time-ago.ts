export type Ago =
  | { kind: 'now' }
  | { kind: 'minutes'; n: number }
  | { kind: 'hours'; n: number }
  | { kind: 'yesterday' }
  | { kind: 'date' };

const MINUTE = 60_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/**
 * «2 ч назад», «вчера» или дата. Часы — только в пределах сегодняшнего дня: скан в 23:00, увиденный
 * в 8 утра, — это «вчера», а не «9 ч назад». Время из будущего (сбитые часы) — «сейчас».
 */
export function timeAgo(date: Date, now: Date): Ago {
  const minutes = Math.floor((now.getTime() - date.getTime()) / MINUTE);
  if (minutes < 1) return { kind: 'now' };
  if (minutes < 60) return { kind: 'minutes', n: minutes };
  if (startOfDay(date) === startOfDay(now)) return { kind: 'hours', n: Math.floor(minutes / 60) };
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  return startOfDay(date) === yesterday ? { kind: 'yesterday' } : { kind: 'date' };
}
