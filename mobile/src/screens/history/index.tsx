import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { RiskDot } from '@/components/score-badge';
import { CenteredState } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { listScans } from '@/lib/db';
import { syncHistory } from '@/lib/sync';
import type { ScanRecord } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

export function HistoryScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    listScans().then(setScans).catch(() => {});
  }, []);

  useFocusEffect(load);

  async function refresh() {
    setRefreshing(true);
    await syncHistory();
    load();
    setRefreshing(false);
  }

  if (!scans.length) return <CenteredState text={t('historyEmpty')} />;

  const dateFormat = new Intl.DateTimeFormat(profile.lang === 'kk' ? 'kk-KZ' : profile.lang, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <FlatList
      style={{ backgroundColor: palette.background }}
      data={scans}
      keyExtractor={(s) => s.id}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      renderItem={({ item }) => (
        <Pressable
          style={[styles.row, { backgroundColor: palette.surface, borderBottomColor: palette.border }]}
          onPress={() => {
            if (item.product_id) router.push({ pathname: '/product/[id]', params: { id: item.product_id } });
            else if (item.barcode) router.push({ pathname: '/barcode/[code]', params: { code: item.barcode } });
          }}
        >
          <RiskDot risk={item.risk ?? 'unknown'} size={16} />
          <View style={styles.body}>
            <Text style={[styles.name, { color: palette.text }]} numberOfLines={1}>
              {item.name ?? item.barcode ?? '—'}
            </Text>
            <Text style={{ color: palette.muted }}>
              {dateFormat.format(new Date(item.scanned_at))}
              {item.submission_id && !item.product_id ? ` · ${t('historyPending')}` : ''}
            </Text>
          </View>
          {item.score != null ? <Text style={[styles.score, { color: palette.text }]}>{item.score}</Text> : null}
        </Pressable>
      )}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '500' },
  score: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
