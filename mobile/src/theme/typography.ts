import type { TextStyle } from 'react-native';

/**
 * Шкала размеров по системным стилям текста Apple: набор фиксирован, поэтому экраны
 * не расползаются в случайные 15, 16, 17 пунктов.
 *
 * Крупные заголовки — плотнее и со сжатой разрядкой (−1…−2 %): крупный текст оптически «рассыпается»,
 * а так заголовок читается одним пятном. Цифры метрик — табличные, чтобы оценка не прыгала при наборе.
 *
 * `maxScale` — предел увеличения при крупном системном шрифте. Основной текст не ограничиваем
 * вовсе (человек выкрутил шрифт — значит, ему так нужно), а заголовки и подписи придерживаем,
 * иначе на телефоне с максимальным шрифтом заголовок съедает экран целиком.
 */
type Style = TextStyle & { maxScale?: number };

const scale = {
  largeTitle: { fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.6, maxScale: 1.6 },
  title1: { fontSize: 28, lineHeight: 33, fontWeight: '800', letterSpacing: -0.45, maxScale: 1.7 },
  title2: { fontSize: 22, lineHeight: 27, fontWeight: '700', letterSpacing: -0.25, maxScale: 1.8 },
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
  metric: { fontSize: 32, lineHeight: 36, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'], maxScale: 1.5 },
} satisfies Record<string, Style>;

export type TextVariant = keyof typeof scale;

/**
 * Шрифт AINA. В React Native начертание — это отдельный файл шрифта: `fontWeight` к своему шрифту не
 * подбирает жирный файл, а на вебе и Android рисует «фальшивый» жирный. Поэтому вес переводится в имя
 * файла (`fontFor`), а сам `fontWeight` сбрасывается в 'normal'.
 *
 * Две роли: `text` — интерфейс и основной текст (Golos Text), `display` — крупные заголовки и цифры
 * оценки (Geologica: свой геометрический характер, на нём стоит «печать вердикта»).
 * Все файлы проверены по таблице cmap: казахские ә ғ қ ң ө ұ ү һ і (и заглавные) есть в каждом.
 * Unbounded, Manrope и Wix Madefor из @expo-google-fonts их не содержат — поэтому не они.
 */
type Role = 'text' | 'display';
type Step = 400 | 500 | 600 | 700 | 800;

const GOLOS: Record<Step, string> = {
  400: 'GolosText_400Regular',
  500: 'GolosText_500Medium',
  600: 'GolosText_600SemiBold',
  700: 'GolosText_700Bold',
  800: 'GolosText_800ExtraBold',
};
// У заголовков Geologica нет текстовых весов: всё ниже 600 — это уже не заголовок.
const GEOLOGICA: Record<Step, string> = {
  400: 'Geologica_600SemiBold',
  500: 'Geologica_600SemiBold',
  600: 'Geologica_600SemiBold',
  700: 'Geologica_700Bold',
  800: 'Geologica_800ExtraBold',
};

const FAMILIES: Record<Role, Record<Step, string>> = { text: GOLOS, display: GEOLOGICA };

/**
 * Файлы для `useFonts`: ключ — имя, которым стиль ссылается на шрифт. Файлы берём по прямому пути,
 * а не из корня пакета: корень подключает все 9 начертаний, и лишний мегабайт уезжал бы в каждое обновление.
 */
export const FONT_FILES: Record<string, number> = {
  GolosText_400Regular: require('@expo-google-fonts/golos-text/400Regular/GolosText_400Regular.ttf'),
  GolosText_500Medium: require('@expo-google-fonts/golos-text/500Medium/GolosText_500Medium.ttf'),
  GolosText_600SemiBold: require('@expo-google-fonts/golos-text/600SemiBold/GolosText_600SemiBold.ttf'),
  GolosText_700Bold: require('@expo-google-fonts/golos-text/700Bold/GolosText_700Bold.ttf'),
  GolosText_800ExtraBold: require('@expo-google-fonts/golos-text/800ExtraBold/GolosText_800ExtraBold.ttf'),
  Geologica_600SemiBold: require('@expo-google-fonts/geologica/600SemiBold/Geologica_600SemiBold.ttf'),
  Geologica_700Bold: require('@expo-google-fonts/geologica/700Bold/Geologica_700Bold.ttf'),
  Geologica_800ExtraBold: require('@expo-google-fonts/geologica/800ExtraBold/Geologica_800ExtraBold.ttf'),
};

function step(weight: TextStyle['fontWeight']): Step {
  if (weight === 'bold') return 700;
  const n = Number(weight);
  if (!n || n <= 400) return 400;
  if (n >= 800) return 800;
  return (Math.round(n / 100) * 100) as Step;
}

/** Стиль начертания для веса: имя файла шрифта и сброшенный `fontWeight`. */
export function fontFor(weight: TextStyle['fontWeight'], role: Role = 'text'): TextStyle {
  return { fontFamily: FAMILIES[role][step(weight)], fontWeight: 'normal' };
}

/** Какие варианты шкалы — «витрина»: крупные заголовки и цифры. */
const DISPLAY: ReadonlySet<TextVariant> = new Set<TextVariant>(['largeTitle', 'title1', 'title2', 'metric']);

export function roleOf(variant: TextVariant): Role {
  return DISPLAY.has(variant) ? 'display' : 'text';
}

// Единый тип значения: иначе у одних вариантов maxScale есть, у других нет,
// и обращение `typography[variant].maxScale` не проходит проверку типов.
export const typography = Object.fromEntries(
  (Object.entries(scale) as [TextVariant, Style][]).map(([variant, style]) => [
    variant,
    { ...style, ...fontFor(style.fontWeight, roleOf(variant)) },
  ]),
) as Record<TextVariant, Style>;

