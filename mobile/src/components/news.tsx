import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { formatDay } from '@/lib/format';
import type { NewsItem, NewsTopic } from '@/lib/news';
import { radius, shadows, spacing, type Tint, usePalette } from '@/theme';

import { Pill } from './pill';
import { ThemedText } from './themed-text';
import type { IconName } from './ui';

/**
 * Темы новостей — свои оттенки раздела, не светофор: розовая «Безопасность» не значит «опасно»,
 * это только рубрика. Слово рубрики всегда рядом со значком.
 */
export const NEWS_TOPICS: Record<NewsTopic, { label: keyof Messages; icon: IconName; tint: Tint }> = {
  safety: { label: 'newsTopicSafety', icon: 'shield-checkmark-outline', tint: 'pink' },
  prices: { label: 'newsTopicPrices', icon: 'pricetag-outline', tint: 'blue' },
  law: { label: 'newsTopicLaw', icon: 'document-text-outline', tint: 'violet' },
  market: { label: 'newsTopicMarket', icon: 'storefront-outline', tint: 'teal' },
};

/** «5 мин назад», «3 ч назад», «вчера», дальше — дата. */
export function useNewsAge() {
  const t = useT();
  const { profile } = useProfile();
  return (publishedAt: number, now = Date.now()) => {
    const minutes = Math.max(0, Math.round((now - publishedAt) / 60_000));
    if (minutes < 1) return t('newsJustNow');
    if (minutes < 60) return t('newsMinutesAgo', { n: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return t('newsHoursAgo', { n: hours });
    if (hours < 48) return t('newsYesterday');
    return formatDay(new Date(publishedAt), profile.lang);
  };
}

/** Новость открывается на сайте издания: мы показываем только заголовок и откуда он. */
export function openNews(item: NewsItem) {
  Linking.openURL(item.link).catch(() => {});
}

function TopicPill({ topic }: { topic: NewsTopic }) {
  const t = useT();
  const look = NEWS_TOPICS[topic];
  return <Pill label={t(look.label)} icon={look.icon} tint={look.tint} />;
}

/** Карточка в ленте «Главной»: рубрика, заголовок в три строки, издание и время. */
export function NewsCard({ item, width }: { item: NewsItem; width: number }) {
  const t = useT();
  const palette = usePalette();
  const age = useNewsAge();
  const when = age(item.publishedAt);
  return (
    <Pressable
      onPress={() => openNews(item)}
      accessibilityRole="link"
      accessibilityLabel={`${t(NEWS_TOPICS[item.topic].label)}. ${item.title}. ${item.source}, ${when}`}
      accessibilityHint={t('newsOpenHint')}
      style={({ pressed }) => [
        styles.card,
        shadows.card,
        { width, backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderColor: palette.border },
      ]}
    >
      <TopicPill topic={item.topic} />
      <ThemedText variant="callout" numberOfLines={3} style={styles.title}>
        {item.title}
      </ThemedText>
      <ThemedText variant="caption" tone="muted" numberOfLines={1}>
        {item.source} · {when}
      </ThemedText>
    </Pressable>
  );
}

/** Строка полной ленты: то же, но во всю ширину и заголовок целиком. */
export function NewsRow({ item }: { item: NewsItem }) {
  const t = useT();
  const palette = usePalette();
  const age = useNewsAge();
  const when = age(item.publishedAt);
  return (
    <Pressable
      onPress={() => openNews(item)}
      accessibilityRole="link"
      accessibilityLabel={`${t(NEWS_TOPICS[item.topic].label)}. ${item.title}. ${item.source}, ${when}`}
      accessibilityHint={t('newsOpenHint')}
      style={({ pressed }) => [
        styles.row,
        shadows.card,
        { backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.rowTop}>
        <TopicPill topic={item.topic} />
        <ThemedText variant="caption" tone="muted" numberOfLines={1} style={styles.rowWhen}>
          {when}
        </ThemedText>
      </View>
      <ThemedText variant="callout" style={styles.title}>
        {item.title}
      </ThemedText>
      <View style={styles.rowSource}>
        <ThemedText variant="footnote" tone="muted" numberOfLines={1} style={styles.flex}>
          {item.source}
        </ThemedText>
        <Ionicons name="open-outline" size={16} color={palette.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 148,
  },
  title: { fontWeight: '600', flexGrow: 1 },
  row: {
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowWhen: { flex: 1, textAlign: 'right' },
  rowSource: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
