import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { RiskDot } from '@/components/score-badge';
import { TabBar } from '@/components/tabs';
import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui';
import type { Risk } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { listScans } from '@/lib/db';
import { type FavoriteRow, listFavorites } from '@/lib/favorites';
import { formatDateTime } from '@/lib/format';
import { syncHistory } from '@/lib/sync';
import type { ScanRecord } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

type Tab = 'scans' | 'favorites';

/** Просмотренное и сохранённое. Оба списка живут на телефоне и работают без сети. */
export function ListsScreen() {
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

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <TabBar<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'scans', label: t('listsScans') },
          { value: 'favorites', label: t('listsFavorites') },
        ]}
      />
      {tab === 'scans' ? (
        <ScanList scans={scans} refreshing={refreshing} onRefresh={refresh} />
      ) : (
        <FavoriteList favorites={favorites} onChanged={load} />
      )}
    </View>
  );
}

function ScanList({
  scans,
  refreshing,
  onRefresh,
}: {
  scans: ScanRecord[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const t = useT();
  const { profile } = useProfile();

  if (!scans.length) return <EmptyState icon="time-outline" title={t('listsScans')} text={t('historyEmpty')} />;

  return (
    <FlatList
      data={scans}
      keyExtractor={(s) => s.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      renderItem={({ item }) => (
        <Row
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode ?? '—'}
          subtitle={
            formatDateTime(new Date(item.scanned_at), profile.lang) +
            (item.submission_id && !item.product_id ? ` · ${t('historyPending')}` : '')
          }
          score={item.score}
          onPress={() => open(item.product_id, item.barcode)}
        />
      )}
    />
  );
}

function FavoriteList({ favorites, onChanged }: { favorites: FavoriteRow[]; onChanged: () => void }) {
  const t = useT();
  const { profile } = useProfile();

  if (!favorites.length) {
    return (
      <EmptyState
        icon="heart-outline"
        title={t('listsFavorites')}
        text={t('favoritesEmpty')}
        action={{ title: t('tabScanner'), onPress: () => router.push('/(tabs)') }}
      />
    );
  }

  return (
    <FlatList
      data={favorites}
      keyExtractor={(f) => f.barcode}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onChanged} />}
      renderItem={({ item }) => (
        <Row
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode}
          subtitle={formatDateTime(new Date(item.added_at), profile.lang)}
          score={item.score}
          onPress={() => open(item.product_id, item.barcode)}
        />
      )}
    />
  );
}

function Row({
  risk,
  name,
  subtitle,
  score,
  onPress,
}: {
  risk: Risk;
  name: string;
  subtitle: string;
  score: number | null;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${subtitle}${score != null ? `, ${score}` : ''}`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderBottomColor: palette.border },
      ]}
      onPress={onPress}
    >
      <RiskDot risk={risk} size={16} />
      <View style={styles.body}>
        <ThemedText variant="callout" numberOfLines={1}>
          {name}
        </ThemedText>
        <ThemedText variant="footnote" tone="muted">
          {subtitle}
        </ThemedText>
      </View>
      {score != null ? (
        <ThemedText variant="title3" style={styles.score}>
          {score}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

function open(productId: string | null, barcode: string | null) {
  if (productId) router.push({ pathname: '/product/[id]', params: { id: productId } });
  else if (barcode) router.push({ pathname: '/barcode/[code]', params: { code: barcode } });
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: { flex: 1, gap: 2 },
  score: { fontVariant: ['tabular-nums'] },
});
