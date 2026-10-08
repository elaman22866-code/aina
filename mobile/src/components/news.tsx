import { Ionicons } from '@expo/vector-icons';
import { memo, type ReactNode, useId } from 'react';
import { Linking, Platform, Pressable, StyleSheet, type TextStyle, useColorScheme, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { formatTime } from '@/lib/format';
import type { NewsItem, NewsTopic } from '@/lib/news';
import { radius, spacing, type Tint, usePalette, useTints } from '@/theme';

import { ThemedText } from './themed-text';
import type { IconName } from './ui';

/**
 * Лента новостей в виде чата Telegram: каждый источник — собеседник со своим аватаром и цветом
 * имени, новость — его сообщение, рубрика — хештег. Цвет и здесь не единственный носитель смысла:
 * имя источника и рубрика всегда написаны словами.
 */

/** Рубрики. Свои оттенки раздела, не светофор: розовая «Безопасность» не значит «опасно». */
export const NEWS_TOPICS: Record<NewsTopic, { label: keyof Messages; icon: IconName; tint: Tint }> = {
  safety: { label: 'newsTopicSafety', icon: 'shield-checkmark-outline', tint: 'pink' },
  prices: { label: 'newsTopicPrices', icon: 'pricetag-outline', tint: 'blue' },
  law: { label: 'newsTopicLaw', icon: 'document-text-outline', tint: 'violet' },
  market: { label: 'newsTopicMarket', icon: 'storefront-outline', tint: 'teal' },
};

/** Новость открывается на сайте издания, пост канала — в Telegram: у себя показываем только начало. */
export function openNews(item: NewsItem) {
  Linking.openURL(item.link).catch(() => {});
}

/**
 * Цвета «чата»: обои, пузыри и служебные плашки. Плашка — затемнение поверх обоев, как в Telegram;
 * белый текст на ней — от 4,5 : 1 на любом месте градиента (проверено расчётом).
 */
const CHAT_LIGHT = {
  wallpaper: ['#D5EBC2', '#E9EFCF', '#F6E2CD'],
  doodle: '#3B7F22',
  doodleOpacity: 0.1,
  bubble: '#FFFFFF',
  bubblePressed: '#EEF3E8',
  service: 'rgba(30,52,32,0.66)',
  onService: '#FFFFFF',
};
const CHAT_DARK: typeof CHAT_LIGHT = {
  wallpaper: ['#0E1D14', '#15201A', '#211B15'],
  doodle: '#FFFFFF',
  doodleOpacity: 0.05,
  bubble: '#213328',
  bubblePressed: '#2A3F31',
  service: 'rgba(255,255,255,0.14)',
  onService: '#E9F2EB',
};

export function useChatColors() {
  return useColorScheme() === 'dark' ? CHAT_DARK : CHAT_LIGHT;
}

const DOODLES: IconName[] = [
  'nutrition-outline', 'fish-outline', 'egg-outline', 'leaf-outline', 'cafe-outline', 'pizza-outline',
  'ice-cream-outline', 'restaurant-outline', 'basket-outline', 'cart-outline',
];
const CELL = 74;

/**
 * Обои чата: мягкий градиент «мята → персик» и разбросанные значки еды, как фирменные обои Telegram.
 * Узор неподвижен — лента скользит поверх. Размер берём у окна: SVG «100%» в абсолютном слое на iOS
 * не растягивается.
 */
export const ChatWallpaper = memo(function ChatWallpaper() {
  const chat = useChatColors();
  const { width, height } = useWindowDimensions();
  const id = useGradientId('news-wallpaper');
  const cols = Math.ceil(width / CELL) + 1;
  const rows = Math.ceil(height / CELL) + 1;
  const doodles: ReactNode[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      // Псевдослучайно, но одинаково при каждом показе: значок, сдвиг и наклон зависят от клетки.
      const style: TextStyle = {
        position: 'absolute',
        left: col * CELL + (row % 2 ? CELL / 2 : 0) + ((i * 13) % 17) - 20,
        top: row * CELL + ((i * 29) % 19) - 12,
        opacity: chat.doodleOpacity,
        transform: [{ rotate: `${((i * 37) % 50) - 25}deg` }],
      };
      doodles.push(<Ionicons key={i} name={DOODLES[(i * 7 + row * 3) % DOODLES.length]} size={24} color={chat.doodle} style={style} />);
    }
  }
  return (
    <View style={styles.wallpaper}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            {chat.wallpaper.map((color, index) => (
              <Stop key={color} offset={index / (chat.wallpaper.length - 1)} stopColor={color} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect width={width} height={height} fill={`url(#${id})`} />
      </Svg>
      {doodles}
    </View>
  );
});

/**
 * Аватары — только не-светофорные оттенки (правило colors.ts): красный или зелёный кружок рядом
 * с новостью читался бы как оценка. Цвет имени в пузыре — `ink` того же оттенка (от 5,5 : 1).
 */
const AVATARS: Record<Tint, { from: string; to: string }> = {
  blue: { from: '#5E9BEF', to: '#2D64C8' },
  violet: { from: '#A487F0', to: '#6D45C6' },
  pink: { from: '#E57BA9', to: '#AD3263' },
  teal: { from: '#3BAFA5', to: '#0B6E73' },
};
const AVATAR_ORDER: Tint[] = ['blue', 'violet', 'pink', 'teal'];

/** Оттенок источника: один и тот же при каждом запуске — по названию. */
export function sourceTint(source: string): Tint {
  let hash = 0;
  for (const char of source) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_ORDER[hash % AVATAR_ORDER.length];
}

/** «Tengrinews» → «T», «Qaz Food Safety» → «QF», «Orda.kz» → «O». */
export function sourceInitials(source: string): string {
  const words = source
    .replace(/\.(kz|ru|com|org|media)$/i, '')
    .split(/[^0-9A-Za-zА-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]+/)
    .filter(Boolean);
  return words.slice(0, 2).map((word) => word[0].toUpperCase()).join('') || '•';
}

/**
 * Свой id градиента у каждого SVG: в браузере `url(#id)` берёт первый элемент с таким id во всём
 * документе, а он может быть на скрытом экране под текущим — и кружок не рисуется.
 */
function useGradientId(prefix: string) {
  return `${prefix}-${useId().replace(/[^A-Za-z0-9]/g, '')}`;
}

export function SourceAvatar({ source, size = 36, icon, tint }: { source: string; size?: number; icon?: IconName; tint?: Tint }) {
  const look = tint ?? sourceTint(source);
  const id = useGradientId('news-avatar');
  return (
    <View style={{ width: size, height: size }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={AVATARS[look].from} />
            <Stop offset="1" stopColor={AVATARS[look].to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${id})`} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        {icon ? (
          <Ionicons name={icon} size={Math.round(size * 0.5)} color="#FFFFFF" />
        ) : (
          <ThemedText allowFontScaling={false} color="#FFFFFF" style={[styles.initials, { fontSize: Math.round(size * 0.38), lineHeight: Math.round(size * 0.46) }]}>
            {sourceInitials(source)}
          </ThemedText>
        )}
      </View>
    </View>
  );
}

/** Хвостик пузыря у последнего сообщения группы — снизу слева, как у входящих в Telegram. */
function BubbleTail({ color }: { color: string }) {
  return (
    <Svg width={10} height={18} viewBox="0 0 10 18" style={styles.tail}>
      <Path d="M10 0 L10 18 L1.6 18 C0.4 18 0 16.9 0.9 16.1 C5.2 12.3 9.2 7.6 10 0 Z" fill={color} />
    </Svg>
  );
}

/** Служебная плашка поверх обоев: дата над сообщениями дня, «Загружаем…». */
export function ChatPill({ children }: { children: ReactNode }) {
  const chat = useChatColors();
  return (
    <View style={[styles.pill, { backgroundColor: chat.service }]}>
      <ThemedText variant="footnote" color={chat.onService} style={styles.pillText}>
        {children}
      </ThemedText>
    </View>
  );
}

export const AVATAR_SIZE = 36;

type MessageProps = {
  item: NewsItem;
  /** Над первой репликой группы — имя источника */
  showName: boolean;
  /** У последней — аватар и хвостик */
  showTail: boolean;
};

/**
 * Новость — сообщение собеседника-источника: имя, текст, хештег рубрики и время. Пост канала
 * эксперта — заголовок, начало текста, просмотры и подпись автора, а под пузырём кнопка «Читать
 * в Telegram», как кнопки ботов.
 */
export const NewsMessage = memo(function NewsMessage({ item, showName, showTail }: MessageProps) {
  const t = useT();
  const palette = usePalette();
  const tints = useTints();
  const chat = useChatColors();
  const { profile } = useProfile();
  const time = formatTime(new Date(item.publishedAt), profile.lang);
  const topic = t(NEWS_TOPICS[item.topic].label);
  const post = item.post;
  const signature = post ? `${post.author}, ${time}` : time;

  return (
    <View style={[styles.messageRow, { paddingBottom: showTail ? spacing.sm : 3 }]}>
      {/* Аватар — у нижнего края пузыря, а не у кнопки под ним, как в Telegram. */}
      <View style={[styles.avatarSlot, post ? styles.avatarAboveButton : null]}>
        {showTail ? <SourceAvatar source={item.source} /> : null}
      </View>
      <View style={styles.messageColumn}>
        <Pressable
          onPress={() => openNews(item)}
          accessibilityRole="link"
          accessibilityLabel={`${item.source}. ${item.title}. ${post?.excerpt ?? ''} ${topic}, ${signature}`}
          accessibilityHint={post ? t('newsOpenPostHint') : t('newsOpenHint')}
          style={({ pressed }) => [
            styles.bubble,
            bubbleShadow,
            showTail && styles.bubbleWithTail,
            { backgroundColor: pressed ? chat.bubblePressed : chat.bubble },
          ]}
        >
          {({ pressed }) => (
            <>
              {showTail ? <BubbleTail color={pressed ? chat.bubblePressed : chat.bubble} /> : null}
              {showName ? (
                <ThemedText variant="footnote" color={tints[sourceTint(item.source)].ink} numberOfLines={1} style={styles.name}>
                  {item.source}
                </ThemedText>
              ) : null}
              <ThemedText variant={post ? 'headline' : 'callout'}>{item.title}</ThemedText>
              {post?.excerpt ? (
                <ThemedText variant="subhead" style={styles.excerpt}>
                  {post.excerpt}
                </ThemedText>
              ) : null}
              <View style={styles.meta}>
                <ThemedText variant="footnote" color={palette.accent} numberOfLines={1} style={styles.tag}>
                  #{topic.toLowerCase()}
                </ThemedText>
                <View style={styles.metaRight}>
                  {post?.views ? (
                    <>
                      <Ionicons name="eye-outline" size={13} color={palette.muted} />
                      <ThemedText variant="caption" tone="muted" style={styles.views}>
                        {post.views}
                      </ThemedText>
                    </>
                  ) : null}
                  <ThemedText variant="caption" tone="muted" numberOfLines={1} style={post ? styles.signature : undefined}>
                    {signature}
                  </ThemedText>
                </View>
              </View>
            </>
          )}
        </Pressable>
        {post ? (
          <Pressable
            onPress={() => openNews(item)}
            accessibilityRole="link"
            accessibilityLabel={t('newsReadInTelegram')}
            style={({ pressed }) => [styles.inlineButton, { backgroundColor: chat.service, opacity: pressed ? 0.75 : 1 }]}
          >
            <Ionicons name="paper-plane" size={15} color={chat.onService} />
            <ThemedText variant="subhead" color={chat.onService} style={styles.inlineText}>
              {t('newsReadInTelegram')}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
});

type ChatRowProps = {
  avatar: ReactNode;
  title: string;
  /** «14:05», «вчера», «5 октября» */
  time: string;
  /** Кто написал последнее сообщение — перед его текстом, как в группах Telegram */
  sender: string;
  text: string;
  unread: number;
  onPress: () => void;
  accessibilityLabel: string;
};

/** Строка списка чатов, как в Telegram: аватар, название, время, последнее сообщение и непрочитанные. */
export function NewsChatRow({ avatar, title, time, sender, text, unread, onPress, accessibilityLabel }: ChatRowProps) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [styles.chatRow, pressed && { backgroundColor: palette.surfaceAlt }]}
    >
      {avatar}
      <View style={styles.chatBody}>
        <View style={styles.chatTop}>
          <ThemedText variant="headline" numberOfLines={1} style={styles.flex}>
            {title}
          </ThemedText>
          <ThemedText variant="caption" tone="muted">
            {time}
          </ThemedText>
        </View>
        <View style={styles.chatBottom}>
          <ThemedText variant="subhead" tone="muted" numberOfLines={2} style={styles.flex}>
            <ThemedText variant="subhead">{sender}: </ThemedText>
            {text}
          </ThemedText>
          {unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: palette.accent }]}>
              <ThemedText variant="caption" color={palette.onAccent} style={styles.badgeText}>
                {unread > 99 ? '99+' : unread}
              </ThemedText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const INLINE_BUTTON = 40;

const bubbleShadow = Platform.select<ViewStyle>({
  ios: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 1.5, shadowOffset: { width: 0, height: 1 } },
  android: { elevation: 1 },
  default: {},
})!;

const styles = StyleSheet.create({
  wallpaper: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  center: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontWeight: '700' },
  flex: { flex: 1 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: spacing.sm },
  avatarSlot: { width: AVATAR_SIZE, marginRight: spacing.sm },
  avatarAboveButton: { marginBottom: INLINE_BUTTON + spacing.xs },
  messageColumn: { flexShrink: 1, maxWidth: 560, gap: spacing.xs },
  bubble: {
    gap: 3,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: 6,
    borderRadius: 18,
  },
  bubbleWithTail: { borderBottomLeftRadius: 4 },
  tail: { position: 'absolute', left: -9, bottom: 0 },
  name: { fontWeight: '700' },
  excerpt: { marginTop: 2 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 },
  tag: { flexShrink: 1, fontWeight: '500' },
  metaRight: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 'auto' },
  views: { marginRight: spacing.xs },
  signature: { fontStyle: 'italic' },
  inlineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: INLINE_BUTTON,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
  },
  inlineText: { fontWeight: '600' },
  pill: { alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: 3, borderRadius: radius.pill },
  pillText: { fontWeight: '600', textAlign: 'center' },
  chatRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  chatBody: { flex: 1, gap: 2 },
  chatTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chatBottom: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontWeight: '700' },
});
