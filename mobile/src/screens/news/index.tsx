import { useState } from 'react';
import { ActivityIndicator, FlatList, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { NEWS_TOPICS, NewsRow } from '@/components/news';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui';
import { useNews } from '@/hooks/use-news';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { formatTime } from '@/lib/format';
import type { NewsTopic } from '@/lib/news';
import { radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

type Filter = NewsTopic | 'all';

const FILTERS: Filter[] = ['all', 'safety', 'prices', 'law', 'market'];

/**
 * Все новости о продуктах питания в Казахстане: рубрики сверху, свежие новости первыми.
 * Лента живёт на телефоне — без сети показывается сохранённая (см. `src/lib/news`).
 */
export function NewsScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const { feed, loading, refresh } = useNews();
  const [filter, setFilter] = useState<Filter>('all');

  const all = feed?.items ?? [];
  const items = filter === 'all' ? all : all.filter((item) => item.topic === filter);
  const count = (f: Filter) => (f === 'all' ? all.length : all.filter((item) => item.topic === f).length);

  const status = feed?.offline
    ? t('newsOffline')
    : feed?.fetchedAt
      ? t('newsUpdated', { time: formatTime(new Date(feed.fetchedAt), profile.lang) })
      : null;

  const empty = () => {
    if (loading && !all.length) {
      return (
        <View style={styles.loading}>
          <ActivityIndicator color={palette.accent} />
          <ThemedText variant="footnote" tone="muted">
            {t('newsLoading')}
          </ThemedText>
        </View>
      );
    }
    if (!feed) return null;
    const text = all.length
      ? t('newsEmptyTopic')
      : !feed.offline
        ? t('newsEmpty')
        : Platform.OS === 'web'
          ? t('newsWeb')
          : t('newsError') + (__DEV__ && feed.error ? `\n${feed.error}` : '');
    return <EmptyState icon="newspaper-outline" title={t('newsTitle')} text={text} fill={false} />;
  };

  return (
    <FlatList
      style={{ backgroundColor: palette.background }}
      data={items}
      keyExtractor={(item) => item.link}
      renderItem={({ item }) => <NewsRow item={item} />}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading && all.length > 0} onRefresh={refresh} />}
      ListHeaderComponent={
        <View style={styles.header}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {FILTERS.map((f) => {
              const selected = f === filter;
              const label = f === 'all' ? t('newsAll') : t(NEWS_TOPICS[f].label);
              return (
                <PressableScale
                  key={f}
                  onPress={() => setFilter(f)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${label}, ${count(f)}`}
                  scaleTo={0.95}
                  style={[
                    styles.chip,
                    selected
                      ? { backgroundColor: palette.accent, borderColor: palette.accent }
                      : { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <ThemedText variant="subhead" color={selected ? palette.onAccent : palette.text} style={styles.chipText}>
                    {label}
                  </ThemedText>
                  <ThemedText variant="footnote" color={selected ? palette.onAccent : palette.muted}>
                    {count(f)}
                  </ThemedText>
                </PressableScale>
              );
            })}
          </ScrollView>
          {status ? (
            <ThemedText variant="footnote" tone="muted" style={styles.status}>
              {status}
            </ThemedText>
          ) : null}
        </View>
      }
      ListEmptyComponent={empty()}
      ListFooterComponent={
        <ThemedText variant="caption" tone="muted" style={styles.note}>
          {t('newsNote')}
        </ThemedText>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxl * 2 },
  header: { gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.md },
  chips: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontWeight: '600' },
  status: { paddingHorizontal: spacing.lg },
  loading: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  note: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, lineHeight: 18 },
});
