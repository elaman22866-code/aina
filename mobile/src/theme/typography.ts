import { Platform, type TextStyle } from 'react-native';

/**
 * Шкала размеров по системным стилям текста Apple: набор фиксирован, поэтому экраны
 * не расползаются в случайные 15, 16, 17 пунктов.
 *
 * `maxScale` — предел увеличения при крупном системном шрифте. Основной текст не ограничиваем
 * вовсе (человек выкрутил шрифт — значит, ему так нужно), а заголовки и подписи придерживаем,
 * иначе на телефоне с максимальным шрифтом заголовок съедает экран целиком.
 */
type Style = TextStyle & { maxScale?: number };

const scale = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700', maxScale: 1.6 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', maxScale: 1.7 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', maxScale: 1.8 },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', maxScale: 1.8 },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24 },
  callout: { fontSize: 16, lineHeight: 21 },
  subhead: { fontSize: 15, lineHeight: 20 },
  footnote: { fontSize: 13, lineHeight: 18 },
  caption: { fontSize: 12, lineHeight: 16, maxScale: 2 },
  /** Подпись раздела: заглавными, с разрядкой. */
  section: { fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.6, maxScale: 1.6 },
  /** Цифры оценки и процентов — крупные и полужирные. */
  metric: { fontSize: 32, lineHeight: 36, fontWeight: '800', maxScale: 1.5 },
} satisfies Record<string, Style>;

export type TextVariant = keyof typeof scale;

// Единый тип значения: иначе у одних вариантов maxScale есть, у других нет,
// и обращение `typography[variant].maxScale` не проходит проверку типов.
export const typography: Record<TextVariant, Style> = scale;

/**
 * Моноширинный шрифт — для чисел в таблицах и итогах дашборда реестра: разряды стоят
 * друг под другом. Размер по-прежнему из шкалы, здесь только начертание.
 */
export const fonts = {
  mono: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, Consolas, monospace' }),
} as const;
