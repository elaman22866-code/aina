import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { RiskDot, riskLabelKey, ScorePill } from '@/components/score-badge';
import { TabBar } from '@/components/tabs';
import { ThemedText } from '@/components/themed-text';
import { EmptyState } from '@/components/ui';
import type { Risk } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { listScans } from '@/lib/db';
import { type FavoriteRow, listFavorites } from '@/lib/favorites';
import { formatDateTime, formatDay, formatTime } from '@/lib/format';
import { groupByDay, latestPerProduct } from '@/lib/history';
import { syncHistory } from '@/lib/sync';
import type { ScanRecord } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

type Tab = 'scans' | 'favorites';

/**
 * Просмотренное и сохранённое. Оба списка живут на телефоне и работают без сети.
 * Своей вкладки у них нет: это то, что видно во вкладке «Поиск», пока строка поиска пуста.
 */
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
  const palette = usePalette();
  const { profile } = useProfile();

  if (!scans.length) return <EmptyState icon="time-outline" title={t('listsScans')} text={t('historyEmpty')} />;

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
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      renderSectionHeader={({ section }) => (
        <View style={[styles.dayHeader, { backgroundColor: palette.background }]}>
          <ThemedText variant="section" tone="muted" accessibilityRole="header">
            {section.title}
          </ThemedText>
        </View>
      )}
      renderItem={({ item }) => (
        <ProductRow
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode ?? '—'}
          subtitle={
            formatTime(new Date(item.scanned_at), profile.lang) +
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
        <ProductRow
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

/**
 * Строка товара в списках и в результатах поиска: светофор, название, подпись и оценка.
 * Цвет точки дублирует подпись оценки для экранного диктора — цвет не единственный носитель.
 * `risk: null` — товар ещё не оценивали: точки нет, место под неё остаётся, строки не пляшут.
 */
export function ProductRow({
  risk,
  name,
  subtitle,
  score,
  onPress,
}: {
  risk: Risk | null;
  name: string;
  subtitle: string;
  score: number | null;
  onPress: () => void;
}) {
  const t = useT();
  const palette = usePalette();
  const verdict = risk ? `. ${t(riskLabelKey(risk))}` : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${subtitle}${verdict}${score != null ? `, ${t('fitScore', { score })}` : ''}`}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderBottomColor: palette.border },
      ]}
      onPress={onPress}
    >
      {risk ? <RiskDot risk={risk} size={14} /> : <View style={styles.noDot} />}
      <View style={styles.body}>
        <ThemedText variant="callout" numberOfLines={2}>
          {name}
        </ThemedText>
        <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
          {subtitle}
        </ThemedText>
      </View>
      {score != null ? <ScorePill score={score} risk={risk ?? 'unknown'} /> : null}
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
}


function open(productId: string | null, barcode: string | null) {
  if (productId) router.push({ pathname: '/product/[id]', params: { id: productId } });
  else if (barcode) router.push({ pathname: '/barcode/[code]', params: { code: barcode } });
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  dayHeader: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xs },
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
  noDot: { width: 14 },
});
