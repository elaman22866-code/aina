import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { usePalette } from '@/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Рисунок значка AINA на сетке 24 × 24. `body` — основная фигура: в контурном виде обводится, в залитом
 * закрашивается. `detail` — внутренние линии: в контурном виде тоже обводятся, в залитом рисуются цветом
 * подложки (`knockout`), чтобы читаться поверх заливки.
 *
 * Фирменная деталь — один угол фигуры заметно мягче остальных (радиус 3–4 против 1,5–2), как у листа
 * в логотипе. Линия везде 1,75, концы и стыки скруглённые.
 */
/** `outer` — линии вне фигуры (второй человек у «людей»): в любом виде рисуются цветом значка. */
type GlyphShape = { body: string[]; detail?: string[]; outer?: string[] };

const GLYPHS = {
  home: {
    body: ['M4 10.6 12 4l8 6.6V17a3.5 3.5 0 0 1-3.5 3.5H6a2 2 0 0 1-2-2Z'],
    detail: ['M10 20.5V16a2 2 0 0 1 4 0v4.5'],
  },
  registry: {
    body: [
      'M4.5 20v-6.5A1.5 1.5 0 0 1 6 12h.5A1.5 1.5 0 0 1 8 13.5V20Z',
      'M10.25 20V8.75A1.75 1.75 0 0 1 12 7a1.75 1.75 0 0 1 1.75 1.75V20Z',
      'M16 20v-8.5a1.5 1.5 0 0 1 1.5-1.5 2 2 0 0 1 2 2v8Z',
    ],
    outer: ['M3.5 20.25h17'],
  },
  scan: {
    body: [],
    detail: [
      'M4 8.5V7a3 3 0 0 1 3-3h1.5',
      'M14.5 4H16a4 4 0 0 1 4 4v.5',
      'M20 15.5V17a3 3 0 0 1-3 3h-1.5',
      'M8.5 20H7a3 3 0 0 1-3-3v-1.5',
      'M7.5 12h9',
    ],
  },
  assistant: {
    body: ['M12 4c4.7 0 8 3 8 7s-3.3 7-8 7c-1 0-1.9-.1-2.8-.4L5 19.5l1.1-3.6C4.8 14.6 4 12.9 4 11c0-4 3.3-7 8-7Z'],
    detail: ['M8.6 11h.01', 'M12 11h.01', 'M15.4 11h.01'],
  },
  profile: {
    body: ['M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z'],
    detail: ['M12 7.75a2.75 2.75 0 1 1 0 5.5 2.75 2.75 0 0 1 0-5.5Z', 'M7.3 17.6c1.1-1.7 2.8-2.6 4.7-2.6s3.6.9 4.7 2.6'],
  },
  search: {
    body: ['M10.75 4a6.75 6.75 0 1 1 0 13.5 6.75 6.75 0 0 1 0-13.5Z'],
    outer: ['M15.9 15.9 20 20'],
  },
  bell: {
    body: ['M6 16.5V11a6 6 0 0 1 12 0v4a4 4 0 0 0 1.5 3H4.5A2 2 0 0 0 6 16.5Z'],
    outer: ['M10 20.5a2 2 0 0 0 4 0'],
  },
  heart: {
    body: ['M12 19.5s-7.5-4.4-7.5-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.5 2.3c0 5.2-7.5 9.6-7.5 9.6Z'],
  },
  back: { body: [], detail: ['M14.5 5.5 8 12l6.5 6.5'] },
  forward: { body: [], detail: ['M9.5 5.5 16 12l-6.5 6.5'] },
  down: { body: [], detail: ['M5.5 9.5 12 16l6.5-6.5'] },
  close: { body: [], detail: ['M6.5 6.5l11 11', 'M17.5 6.5l-11 11'] },
  share: {
    body: [],
    detail: [
      'M8.5 9.5H7a2 2 0 0 0-2 2V18a2 2 0 0 0 2 2h9.5a2.5 2.5 0 0 0 2.5-2.5v-6a2 2 0 0 0-2-2h-1.5',
      'M12 14V3.75',
      'M8.75 7 12 3.75 15.25 7',
    ],
  },
  care: {
    body: ['M4 9a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7.5a3.5 3.5 0 0 1-3.5 3.5H6a2 2 0 0 1-2-2Z'],
    detail: ['M12 10.75v5.5', 'M9.25 13.5h5.5'],
    outer: ['M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7'],
  },
  halal: {
    body: ['M12 3.5a5.25 5.25 0 1 1 0 10.5 5.25 5.25 0 0 1 0-10.5Z'],
    detail: ['M10 8.9l1.4 1.4 2.6-2.6'],
    outer: ['M8.6 13 7.25 20 12 17.75 16.75 20 15.4 13'],
  },
  shield: {
    body: ['M12 3.5 19 6v5.2c0 4.4-3 7.6-7 9.3-4-1.7-7-4.9-7-9.3V6.5a4 4 0 0 1 2.6-1.2Z'],
    detail: ['M9 12l2 2 4-4'],
  },
  sparkles: {
    body: [
      'M11 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5Z',
      'M18 14.5c.25 1.6 1 2.35 2.5 2.5-1.5.15-2.25.9-2.5 2.5-.25-1.6-1-2.35-2.5-2.5 1.5-.15 2.25-.9 2.5-2.5Z',
    ],
  },
  news: {
    body: ['M4 6.5a1.5 1.5 0 0 1 1.5-1.5h9.5a1.5 1.5 0 0 1 1.5 1.5v14H7.5A3.5 3.5 0 0 1 4 17Z'],
    detail: ['M7.5 9h5.5', 'M7.5 12.25h5.5', 'M7.5 15.5h3'],
    outer: ['M16.5 10h2a1.5 1.5 0 0 1 1.5 1.5v6.5a2.5 2.5 0 0 1-2.5 2.5h-1'],
  },
  folder: {
    body: ['M4 7a1.5 1.5 0 0 1 1.5-1.5h3.6l2 2h7.4A1.5 1.5 0 0 1 20 9v7.5a3.5 3.5 0 0 1-3.5 3.5h-11A1.5 1.5 0 0 1 4 18.5Z'],
  },
  external: {
    body: [],
    detail: ['M13.5 4.5h6v6', 'M19.5 4.5 11 13', 'M17 13.5V17a3 3 0 0 1-3 3H7a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h3.5'],
  },
  document: {
    body: ['M6 5.5A1.5 1.5 0 0 1 7.5 4H14l4.5 4.5V17a3 3 0 0 1-3 3h-8A1.5 1.5 0 0 1 6 18.5Z'],
    detail: ['M14 4v3a1.5 1.5 0 0 0 1.5 1.5h3', 'M9 12.5h6', 'M9 16h4'],
  },
  store: {
    body: [],
    detail: [
      'M4 9.5 5.3 5.2A1.5 1.5 0 0 1 6.7 4h10.6a1.5 1.5 0 0 1 1.4 1.2L20 9.5a2.67 2.67 0 0 1-5.33 0 2.67 2.67 0 0 1-5.34 0A2.67 2.67 0 0 1 4 9.5Z',
      'M5.5 12v6a2 2 0 0 0 2 2h9a3 3 0 0 0 3-3v-5',
      'M10 20v-4a2 2 0 0 1 4 0v4',
    ],
  },
  // Голова и плечи — обе части фигуры: в залитом виде закрашиваются, а не «выбиваются» цветом подложки.
  person: {
    body: ['M12 4a3.75 3.75 0 1 1 0 7.5A3.75 3.75 0 0 1 12 4Z', 'M5 20c.8-3.4 3.6-5.5 7-5.5s6.2 2.1 7 5.5Z'],
  },
  time: { body: ['M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z'], detail: ['M12 7.5V12l3 2'] },
  people: {
    body: ['M9.5 5a3.25 3.25 0 1 1 0 6.5 3.25 3.25 0 0 1 0-6.5Z', 'M3.5 19.5c.7-3 3-4.75 6-4.75s5.3 1.75 6 4.75Z'],
    outer: ['M15.5 5.3a3.25 3.25 0 0 1 0 6.1', 'M17.5 14.9c1.6.6 2.7 2.2 3 4.6'],
  },
  options: { body: [], detail: ['M4 7h9', 'M17 7h3', 'M4 17h3', 'M11 17h9', 'M15 4.75v4.5', 'M9 14.75v4.5'] },
  help: { body: ['M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z'], detail: ['M9.75 9.5a2.3 2.3 0 0 1 4.5.6c0 1.6-2.25 1.9-2.25 3.4', 'M12 16.75h.01'] },
  edit: {
    body: ['M4.5 19.5l1-4.5L15.8 4.7a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L9 18.5Z'],
    detail: ['M14.25 6.25l3.5 3.5'],
  },
  check: { body: [], detail: ['M5 12.5l4.5 4.5L19 7.5'] },
  alert: { body: ['M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z'], detail: ['M12 7.75v5', 'M12 16.25h.01'] },
  info: { body: ['M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17Z'], detail: ['M12 11v5.25', 'M12 7.75h.01'] },
  refresh: { body: [], detail: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4.5v4h-4'] },
  camera: {
    body: ['M4 9a2 2 0 0 1 2-2h2l1.5-2.5h5L16 7h2a2 2 0 0 1 2 2v7.5a3.5 3.5 0 0 1-3.5 3.5H6a2 2 0 0 1-2-2Z'],
    detail: ['M12 9.75a3.25 3.25 0 1 1 0 6.5 3.25 3.25 0 0 1 0-6.5Z'],
  },
  barcode: {
    body: [],
    detail: [
      'M4 8.5V7a3 3 0 0 1 3-3h1.5',
      'M14.5 4H16a4 4 0 0 1 4 4v.5',
      'M20 15.5V17a3 3 0 0 1-3 3h-1.5',
      'M8.5 20H7a3 3 0 0 1-3-3v-1.5',
      'M8.5 8.5v7',
      'M11 8.5v7',
      'M13.5 8.5v7',
      'M15.5 8.5v7',
    ],
  },
  flask: {
    body: ['M10 4h4v5.2l4.7 7.6a2.4 2.4 0 0 1-2 3.2H7.2a2 2 0 0 1-1.7-3l4.5-7.8Z'],
    detail: ['M9 4h6', 'M7.6 15h8.8'],
  },
  history: { body: [], detail: ['M4 5v4.5h4.5', 'M4.3 9.5A8.3 8.3 0 1 1 3.7 13', 'M12 8v4.5l3 2'] },
  torch: { body: ['M13 3 5.5 13.2H11L10 21l8-10.6h-5.6Z'] },
  keyboard: {
    body: ['M5 6.5h14a2 2 0 0 1 2 2v6a3 3 0 0 1-3 3H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z'],
    detail: ['M7 10h.01', 'M10.3 10h.01', 'M13.7 10h.01', 'M17 10h.01', 'M8.5 14h7'],
  },
  arrowBack: { body: [], detail: ['M20 12H4', 'M11 5l-7 7 7 7'] },
  arrowUpLeft: { body: [], detail: ['M17.5 17.5 7 7', 'M7 14.5V7h7.5'] },
  scales: {
    body: [],
    detail: [
      'M12 4v15.5',
      'M8 19.5h8',
      'M5 7h14',
      'M5 7 2.5 13.2a2.7 2.7 0 0 0 5 0Z',
      'M19 7l-2.5 6.2a2.7 2.7 0 0 0 5 0Z',
    ],
  },
  plus: { body: [], detail: ['M12 5v14', 'M5 12h14'] },
  copy: {
    body: ['M10.5 8h7a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8 17.5v-7A2.5 2.5 0 0 1 10.5 8Z'],
    outer: ['M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8'],
  },
} satisfies Record<string, GlyphShape>;

export type AinaIconName = keyof typeof GLYPHS;
export type IconName = AinaIconName | IoniconName;

/**
 * Старые имена Ionicons, у которых уже есть свой рисунок: экраны переводятся на `Icon` без правки имён,
 * а значок AINA появляется сам. Чего нет в таблице — пока рисует Ionicons.
 */
const FROM_IONICONS: Partial<Record<IoniconName, { name: AinaIconName; filled?: boolean }>> = {
  home: { name: 'home', filled: true },
  'home-outline': { name: 'home' },
  'stats-chart': { name: 'registry', filled: true },
  'stats-chart-outline': { name: 'registry' },
  scan: { name: 'scan' },
  'scan-outline': { name: 'scan' },
  'chatbubble-ellipses': { name: 'assistant', filled: true },
  'chatbubble-ellipses-outline': { name: 'assistant' },
  'person-circle': { name: 'profile', filled: true },
  'person-circle-outline': { name: 'profile' },
  search: { name: 'search' },
  'search-outline': { name: 'search' },
  notifications: { name: 'bell', filled: true },
  'notifications-outline': { name: 'bell' },
  heart: { name: 'heart', filled: true },
  'heart-outline': { name: 'heart' },
  'chevron-back': { name: 'back' },
  'arrow-back': { name: 'back' },
  'chevron-forward': { name: 'forward' },
  'chevron-down': { name: 'down' },
  close: { name: 'close' },
  'share-outline': { name: 'share' },
  'share-social-outline': { name: 'share' },
  medkit: { name: 'care', filled: true },
  'medkit-outline': { name: 'care' },
  ribbon: { name: 'halal', filled: true },
  'ribbon-outline': { name: 'halal' },
  'shield-checkmark': { name: 'shield', filled: true },
  'shield-checkmark-outline': { name: 'shield' },
  sparkles: { name: 'sparkles', filled: true },
  'sparkles-outline': { name: 'sparkles' },
  newspaper: { name: 'news', filled: true },
  'newspaper-outline': { name: 'news' },
  'folder-open-outline': { name: 'folder' },
  'folder-outline': { name: 'folder' },
  'open-outline': { name: 'external' },
  'document-text': { name: 'document', filled: true },
  'document-text-outline': { name: 'document' },
  'document-outline': { name: 'document' },
  'storefront-outline': { name: 'store' },
  person: { name: 'person', filled: true },
  'person-outline': { name: 'person' },
  time: { name: 'time', filled: true },
  'time-outline': { name: 'time' },
  'people-outline': { name: 'people' },
  'options-outline': { name: 'options' },
  'help-circle': { name: 'help', filled: true },
  'help-circle-outline': { name: 'help' },
  'create-outline': { name: 'edit' },
  checkmark: { name: 'check' },
  'alert-circle': { name: 'alert', filled: true },
  'alert-circle-outline': { name: 'alert' },
  'information-circle': { name: 'info', filled: true },
  'information-circle-outline': { name: 'info' },
  refresh: { name: 'refresh' },
  'camera-outline': { name: 'camera' },
  'barcode-outline': { name: 'barcode' },
  'flask-outline': { name: 'flask' },
};

export const STROKE = 1.75;

/** Только рисунок AINA — для вкладок, где значок морфит из контура в заливку. */
export function Glyph({
  name,
  size = 24,
  color,
  filled = false,
  knockout,
}: {
  name: AinaIconName;
  size?: number;
  color: string;
  filled?: boolean;
  /** Цвет внутренних линий поверх заливки — обычно цвет подложки под значком. */
  knockout?: string;
}) {
  const palette = usePalette();
  const glyph: GlyphShape = GLYPHS[name];
  const inner = filled ? (knockout ?? palette.surface) : color;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {glyph.body.map((d) => (
        <Path
          key={d}
          d={d}
          stroke={color}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill={filled ? color : 'none'}
        />
      ))}
      {(glyph.detail ?? []).map((d) => (
        <Path
          key={d}
          d={d}
          // У значков без «тела» (стрелки, сканер) линии — это и есть рисунок: на заливке их не выбиваем.
          stroke={glyph.body.length ? inner : color}
          strokeWidth={/\.01$/.test(d) ? STROKE * 1.6 : STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {(glyph.outer ?? []).map((d) => (
        <Path key={d} d={d} stroke={color} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}

/**
 * Значок приложения. Понимает свои имена (`'home'`, `'care'`…) и старые имена Ionicons: если для
 * Ionicons-имени уже есть рисунок AINA — рисует его, иначе пока Ionicons. Цвет — всегда из темы
 * через `color`. Для чтения с экрана значок скрыт: смысл несёт подпись рядом.
 */
export function Icon({
  name,
  size = 24,
  color,
  filled,
  knockout,
  style,
}: {
  name: IconName;
  size?: number;
  color: string;
  filled?: boolean;
  knockout?: string;
  style?: StyleProp<ViewStyle>;
}) {
  // Сначала таблица Ionicons: у совпадающих имён («heart», «home») Ionicons-вариант залитый, и старые
  // экраны должны получить тот же вид. Свои имена без пары в Ionicons — напрямую.
  const own = FROM_IONICONS[name as IoniconName] ?? (name in GLYPHS ? { name: name as AinaIconName } : undefined);
  return (
    <View style={style} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {own ? (
        <Glyph name={own.name} size={size} color={color} filled={filled ?? ('filled' in own && own.filled)} knockout={knockout} />
      ) : (
        <Ionicons name={name as IoniconName} size={size} color={color} />
      )}
    </View>
  );
}
