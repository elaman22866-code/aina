import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ChatPill, ChatWallpaper, NEWS_TOPICS, NewsMessage, SourceAvatar, useChatColors } from '@/components/news';
import { ThemedText } from '@/components/themed-text';
import { useNews, useNewsSeen } from '@/hooks/use-news';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { formatDay, formatTime } from '@/lib/format';
import { type ChatRow, chatRows, dayStart, markNewsSeen, type NewsItem, type NewsTopic } from '@/lib/news';
import { fontFor, shadows, spacing, TOUCH_TARGET, usePalette } from '@/theme';

/** `expert` — посты канала эксперта (Qaz Food Safety), остальное — рубрики. */
type Filter = NewsTopic | 'all' | 'expert';

const TOPICS: NewsTopic[] = ['safety', 'prices', 'law', 'market'];
const DAY = 24 * 60 * 60 * 1000;

const pick = (items: NewsItem[], filter: Filter) =>
  filter === 'all' ? items : filter === 'expert' ? items.filter((item) => item.post) : items.filter((item) => item.topic === filter);

/**
 * Новости о продуктах в Казахстане — чатом, как в Telegram: свежие внизу, над сообщениями дня —
 * плашка с датой, у каждого источника свой аватар. Сверху вкладки рубрик, как темы в группах
 * Telegram, снизу — «Обновить» на месте поля ввода. Лента живёт на телефоне (`src/lib/news`).
 */
export function NewsScreen() {
  const t = useT();
  const palette = usePalette();
  const chat = useChatColors();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const params = useLocalSearchParams<{ tab?: string }>();
  const { feed, loading, refresh } = useNews();
  const clock = useNewsSeen();
  const [filter, setFilter] = useState<Filter>(params.tab === 'expert' ? 'expert' : 'all');
  const [away, setAway] = useState(false);
  const list = useRef<FlatList<ChatRow>>(null);

  const all = useMemo(() => feed?.items ?? [], [feed]);
  const rows = useMemo(() => chatRows(pick(all, filter)), [all, filter]);
  // Рубрики без новостей не показываем: «Цены 0» — пустой ход. Выбранная остаётся, даже если лента
  // обновилась и опустошила её: вкладка не должна исчезать из-под пальца.
  const tabs: Filter[] = [
    'all',
    ...(all.some((item) => item.post) ? (['expert'] as const) : []),
    ...TOPICS.filter((topic) => topic === filter || all.some((item) => item.topic === topic)),
  ];

  // Ленту открыли — всё прочитано: на «Главной» обнуляется счётчик. Отмечаем и при уходе — новости,
  // пришедшие, пока экран был открыт, тоже прочитаны.
  useFocusEffect(
    useCallback(() => {
      markNewsSeen();
      return () => {
        markNewsSeen();
      };
    }, []),
  );

  const subtitle = loading
    ? t('newsUpdating')
    : feed?.offline
      ? t('newsOfflineShort')
      : feed?.fetchedAt
        ? t('newsSubtitle', { time: formatTime(new Date(feed.fetchedAt), profile.lang) })
        : '';

  const dayLabel = (day: number) => {
    const today = clock ? dayStart(clock.now) : null;
    if (day === today) return t('newsToday');
    if (today === null) return formatDay(new Date(day), profile.lang);
    if (day === dayStart(today - DAY / 2)) return t('newsYesterdayTitle');
    return formatDay(new Date(day), profile.lang);
  };

  const label = (f: Filter) => (f === 'all' ? t('newsAll') : f === 'expert' ? t('newsExpert') : t(NEWS_TOPICS[f].label));

  const select = (f: Filter) => {
    setFilter(f);
    setAway(false);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  let empty: string | null = null;
  if (!rows.length) {
    if (loading || !feed) empty = t('newsLoading');
    else if (all.length) empty = t('newsEmptyTopic');
    else if (!feed.offline) empty = t('newsEmpty');
    else if (Platform.OS === 'web') empty = t('newsWeb');
    else empty = t('newsError') + (__DEV__ && feed.error ? `\n${feed.error}` : '');
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <View style={styles.title}>
              <SourceAvatar source="news" icon="newspaper" tint="blue" size={36} />
              <View style={styles.titleText}>
                <ThemedText variant="headline" numberOfLines={1}>
                  {t('newsHomeTitle')}
                </ThemedText>
                <ThemedText variant="caption" numberOfLines={1} color={loading ? palette.accent : palette.muted}>
                  {subtitle}
                </ThemedText>
              </View>
            </View>
          ),
        }}
      />

      <View style={[styles.tabs, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsContent}>
          {tabs.map((f) => {
            const selected = f === filter;
            const count = pick(all, f).length;
            return (
              <Pressable
                key={f}
                onPress={() => select(f)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${label(f)}, ${count}`}
                style={styles.tab}
              >
                <View style={styles.tabInner}>
                  {f === 'expert' ? <Icon name="school-outline" size={16} color={selected ? palette.accent : palette.muted} /> : null}
                  <ThemedText variant="subhead" color={selected ? palette.accent : palette.muted} style={styles.tabText}>
                    {label(f)}
                  </ThemedText>
                  <View style={[styles.count, { backgroundColor: selected ? palette.accent : palette.surfaceAlt }]}>
                    <ThemedText variant="caption" color={selected ? palette.onAccent : palette.muted} style={styles.countText}>
                      {count}
                    </ThemedText>
                  </View>
                </View>
                <View style={[styles.indicator, selected && { backgroundColor: palette.accent }]} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.chat}>
        <ChatWallpaper />
        {empty ? (
          <View style={styles.emptyWrap}>
            <View style={[styles.emptyCard, { backgroundColor: chat.service }]}>
              {loading || !feed ? (
                <ActivityIndicator color={chat.onService} />
              ) : (
                <Icon name="newspaper-outline" size={28} color={chat.onService} />
              )}
              <ThemedText variant="subhead" color={chat.onService} style={styles.center}>
                {empty}
              </ThemedText>
            </View>
          </View>
        ) : (
          <FlatList
            ref={list}
            inverted
            data={rows}
            keyExtractor={(row) => (row.kind === 'day' ? `day-${row.day}` : row.item.link)}
            renderItem={({ item: row }) =>
              row.kind === 'day' ? (
                <View style={styles.day}>
                  <ChatPill>{dayLabel(row.day)}</ChatPill>
                </View>
              ) : (
                <NewsMessage item={row.item} showName={row.showName} showTail={row.showTail} />
              )
            }
            contentContainerStyle={styles.content}
            // Список перевёрнут: «подвал» — это самый верх чата, приветствие канала.
            ListFooterComponent={
              <View style={[styles.intro, { backgroundColor: chat.service }]}>
                <Icon name="newspaper-outline" size={22} color={chat.onService} />
                <ThemedText variant="footnote" color={chat.onService} style={styles.center}>
                  {t('newsNote')}
                </ThemedText>
              </View>
            }
            onScroll={(event) => setAway(event.nativeEvent.contentOffset.y > 480)}
            scrollEventThrottle={64}
            initialNumToRender={14}
          />
        )}
        {away && !empty ? (
          <Pressable
            onPress={() => {
              list.current?.scrollToOffset({ offset: 0, animated: true });
              setAway(false);
            }}
            accessibilityRole="button"
            accessibilityLabel={t('newsToLatest')}
            style={[styles.down, shadows.float, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Icon name="chevron-down" size={24} color={palette.muted} />
          </Pressable>
        ) : null}
      </View>

      <View style={[styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border, paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <Pressable
          onPress={refresh}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={t('newsRefresh')}
          accessibilityState={{ busy: loading, disabled: loading }}
          style={({ pressed }) => [styles.barButton, pressed && { opacity: 0.6 }]}
        >
          {loading ? <ActivityIndicator color={palette.accent} /> : <Icon name="refresh" size={20} color={palette.accent} />}
          <ThemedText variant="headline" color={palette.accent}>
            {loading ? t('newsUpdatingButton') : t('newsRefresh')}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, maxWidth: 280 },
  titleText: { flexShrink: 1 },
  tabs: { borderBottomWidth: StyleSheet.hairlineWidth },
  tabsContent: { paddingHorizontal: spacing.sm },
  tab: { minHeight: TOUCH_TARGET, justifyContent: 'flex-end', paddingHorizontal: spacing.md },
  tabInner: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: spacing.sm },
  tabText: { ...fontFor('600') },
  count: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  countText: { ...fontFor('700') },
  indicator: { height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: 'transparent' },
  chat: { flex: 1, overflow: 'hidden' },
  content: { paddingTop: spacing.md, paddingBottom: spacing.lg },
  day: { paddingVertical: spacing.sm },
  intro: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: 340,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
  },
  center: { textAlign: 'center' },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyCard: { alignItems: 'center', gap: spacing.sm, maxWidth: 320, padding: spacing.lg, borderRadius: 18 },
  down: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm },
  barButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: TOUCH_TARGET },
});
