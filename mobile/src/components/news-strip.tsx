import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useNews, useNewsSeen } from '@/hooks/use-news';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { formatDay, formatTime } from '@/lib/format';
import { dayStart, type NewsItem } from '@/lib/news';
import { radius, shadows, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { NewsChatRow, SourceAvatar } from './news';
import { ThemedText } from './themed-text';
import { SectionTitle } from './ui';

const DAY = 24 * 60 * 60 * 1000;
const CHAT_AVATAR = 52;

/**
 * Новости о продуктах в Казахстане — списком чатов, как в Telegram: общая лента и канал эксперта
 * Qaz Food Safety, у каждого последнее сообщение и число непрочитанных (свежее последнего открытия
 * ленты). Блок виден всегда: пока лента грузится — «Загружаем…», не загрузилась — сообщение и повтор
 * по нажатию (в разработке — с причиной), иначе новость о блоке не узнать.
 */
export function NewsStrip() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const { feed, loading, refresh } = useNews();
  const clock = useNewsSeen();
  const items = feed?.items ?? [];
  const latest = items[0];
  const latestPost = items.find((item) => item.post);
  const unread = (list: NewsItem[]) => {
    if (!clock) return 0;
    // Ленту ещё не открывали — непрочитанными считаем новости последних суток, а не все 80.
    const since = clock.seenAt ?? clock.now - DAY;
    return list.filter((item) => item.publishedAt > since).length;
  };

  const when = (at: number) => {
    const day = dayStart(at);
    const today = dayStart(clock?.now ?? at);
    if (day === today) return formatTime(new Date(at), profile.lang);
    if (day === dayStart(today - DAY / 2)) return t('newsYesterday');
    return formatDay(new Date(at), profile.lang);
  };

  let placeholder: ReactNode = null;
  if (!items.length) {
    const failed = !loading && feed?.offline;
    placeholder = (
      <Pressable
        onPress={failed ? refresh : undefined}
        disabled={!failed}
        accessibilityRole={failed ? 'button' : undefined}
        style={[styles.newsPlaceholder, { backgroundColor: palette.surface, borderColor: palette.border }]}
      >
        {loading || !feed ? <ActivityIndicator color={palette.accent} /> : null}
        <ThemedText variant="footnote" tone="muted" style={styles.grow}>
          {loading || !feed ? t('newsLoading') : failed ? t('newsRetry') : t('newsEmpty')}
          {failed && __DEV__ && feed?.error ? `\n${feed.error}` : ''}
        </ThemedText>
      </Pressable>
    );
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.title}>
        <SectionTitle action={{ label: t('newsAll'), onPress: () => router.push('/news') }}>{t('newsHomeTitle')}</SectionTitle>
      </View>
      {placeholder ??
        (latest ? (
          <View style={[styles.chats, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <NewsChatRow
              avatar={<SourceAvatar source="news" icon="newspaper" tint="blue" size={CHAT_AVATAR} />}
              title={t('newsChatTitle')}
              time={when(latest.publishedAt)}
              sender={latest.source}
              text={latest.title}
              unread={unread(items)}
              onPress={() => router.push('/news')}
              accessibilityLabel={`${t('newsChatTitle')}. ${t('newsUnread', { n: unread(items) })}. ${latest.source}: ${latest.title}`}
            />
            {latestPost ? (
              <>
                <View style={[styles.chatDivider, { backgroundColor: palette.border }]} />
                <NewsChatRow
                  avatar={<SourceAvatar source={latestPost.source} size={CHAT_AVATAR} />}
                  title={latestPost.source}
                  time={when(latestPost.publishedAt)}
                  sender={latestPost.post?.author ?? latestPost.source}
                  text={latestPost.title}
                  unread={unread(items.filter((item) => item.post))}
                  onPress={() => router.push({ pathname: '/news', params: { tab: 'expert' } })}
                  accessibilityLabel={`${latestPost.source}, ${t('newsExpertAbout')}. ${latestPost.title}`}
                />
              </>
            ) : null}
          </View>
        ) : null)}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  title: { paddingHorizontal: spacing.lg },
  grow: { flex: 1 },
  chats: { marginHorizontal: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  // Разделитель от текста, а не от края — как в списке чатов Telegram.
  chatDivider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg + CHAT_AVATAR + spacing.md },
  newsPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    minHeight: TOUCH_TARGET + spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
