/** Приветствие по часам телефона. Ночью — «Добрый вечер»: «Доброй ночи» по-русски прощание. */
export type GreetingKey = 'greetingMorning' | 'greetingDay' | 'greetingEvening';

export function greetingKey(hour: number): GreetingKey {
  if (hour >= 5 && hour < 12) return 'greetingMorning';
  if (hour >= 12 && hour < 18) return 'greetingDay';
  return 'greetingEvening';
}
