import { router, useFocusEffect } from 'expo-router';
import { type ReactElement, useCallback, useState } from 'react';
import { FlatList, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { productHref, ProductRow, rowPosition } from '@/components/product-row';
import { ScreenHero } from '@/components/screen-hero';
import { TabBar } from '@/components/tabs';
import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { listScans } from '@/lib/db';
import { type FavoriteRow, listFavorites } from '@/lib/favorites';
import { formatDay, formatTime } from '@/lib/format';
import { groupByDay, latestPerProduct } from '@/lib/history';
import { syncHistory } from '@/lib/sync';
import type { ScanRecord } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

type Tab = 'scans' | 'favorites';

/** Вкладка «История»: просмотренное по дням и сохранённое. Оба списка живут на телефоне и работают без сети. */
export function HistoryScreen() {
  const t = useT();
  const palette = usePalette();
  const [tab, setTab] = useState<Tab>('scans');
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [favorites, setFavorites] = useState<FavoriteRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    listScans().then(setScans).catch(() => {});
    listFavorites().then(setFavorites).catch(() => {});
  }, []);

  useFocusEffect(load);

  async function refresh() {
    setRefreshing(true);
    await syncHistory().catch(() => {});
    load();
    setRefreshing(false);
  }

  const header = (
    <ScreenHero title={t('tabHistory')}>
      <TabBar<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'scans', label: t('listsScans') },
          { value: 'favorites', label: t('listsFavorites') },
        ]}
      />
    </ScreenHero>
  );

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      {tab === 'scans' ? (
        <ScanList scans={scans} header={header} refreshing={refreshing} onRefresh={refresh} />
      ) : (
        <FavoriteList favorites={favorites} header={header} onChanged={load} />
      )}
    </View>
  );
}

function ScanList({
  scans,
  header,
  refreshing,
  onRefresh,
}: {
  scans: ScanRecord[];
  header: ReactElement;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();

  // По дням: «Сегодня», «Вчера», дальше дата. В строке остаётся только время — день уже в заголовке.
  const sections = groupByDay(latestPerProduct(scans), (s) => new Date(s.scanned_at)).map((group) => ({
    title:
      group.daysAgo === 0 ? t('listsToday') : group.daysAgo === 1 ? t('listsYesterday') : formatDay(group.date, profile.lang),
    data: group.items,
  }));

  return (
    <SectionList
      sections={sections}
      keyExtractor={(s) => s.id}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <EmptyState
          illustration="empty-history"
          title={t('listsScans')}
          text={t('historyEmpty')}
          action={{ title: t('homeScanTitle'), onPress: () => router.navigate('/scanner') }}
          fill={false}
        />
      }
      contentContainerStyle={styles.listContent}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.accent} colors={[palette.accent]} />}
      renderSectionHeader={({ section }) => (
        <View style={styles.dayHeader}>
          <ThemedText variant="headline" accessibilityRole="header">
            {section.title}
          </ThemedText>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <ProductRow
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode ?? '—'}
          barcode={item.barcode}
          subtitle={item.submission_id && !item.product_id ? t('historyPending') : undefined}
          trailing={formatTime(new Date(item.scanned_at), profile.lang)}
          score={item.score}
          href={productHref(item.product_id, item.barcode)}
          position={rowPosition(index, section.data.length)}
        />
      )}
    />
  );
}

function FavoriteList({ favorites, header, onChanged }: { favorites: FavoriteRow[]; header: ReactElement; onChanged: () => void }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();

  return (
    <FlatList
      data={favorites}
      keyExtractor={(f) => f.barcode}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <EmptyState
          illustration="empty-favorites"
          title={t('listsFavorites')}
          text={t('favoritesEmpty')}
          action={{ title: t('homeScanTitle'), onPress: () => router.navigate('/scanner') }}
          fill={false}
        />
      }
      contentContainerStyle={styles.listContent}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onChanged} tintColor={palette.accent} colors={[palette.accent]} />}
      renderItem={({ item, index }) => (
        <ProductRow
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode}
          barcode={item.barcode}
          subtitle={formatDay(new Date(item.added_at), profile.lang)}
          score={item.score}
          href={productHref(item.product_id, item.barcode)}
          position={rowPosition(index, favorites.length)}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  listContent: { paddingBottom: spacing.xxl * 2 },
  dayHeader: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
});
