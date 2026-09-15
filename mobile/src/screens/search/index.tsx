import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { RiskDot } from '@/components/score-badge';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { NetworkError, searchProducts } from '@/lib/api';
import { searchCached } from '@/lib/db';
import type { ProductSummary } from '@/lib/types';
import { radius, spacing, usePalette } from '@/theme';

const MIN_QUERY = 2;

export function SearchScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [offline, setOffline] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_QUERY) {
      setItems([]);
      setSearched(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const found = await searchProducts(q, profile.lang);
        if (!cancelled) {
          setItems(found);
          setOffline(false);
        }
      } catch (e) {
        if (!(e instanceof NetworkError) || cancelled) return;
        const cached = await searchCached(q);
        setItems(
          cached.map((c) => ({
            id: c.id,
            barcode: c.barcode,
            name: c.name,
            brand: c.brand,
            score: c.classification.score,
            overall: c.classification.overall,
          })),
        );
        setOffline(true);
      } finally {
        if (!cancelled) setSearched(true);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, profile.lang]);

  return (
    <View style={[styles.container, { backgroundColor: palette.background }]}>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('searchPlaceholder')}
        placeholderTextColor={palette.muted}
        autoCorrect={false}
        clearButtonMode="while-editing"
        style={[styles.input, { color: palette.text, backgroundColor: palette.surface, borderColor: palette.border }]}
        accessibilityLabel={t('searchPlaceholder')}
      />
      {offline ? <Text style={[styles.note, { color: palette.muted }]}>{t('searchOffline')}</Text> : null}
      <FlatList
        data={items}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          searched ? <Text style={[styles.note, { color: palette.muted }]}>{t('searchEmpty')}</Text> : null
        }
        renderItem={({ item }) => (
          <Pressable
            style={[styles.row, { borderBottomColor: palette.border }]}
            onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.id } })}
          >
            <RiskDot risk={item.overall} size={16} />
            <View style={styles.body}>
              <Text style={[styles.name, { color: palette.text }]} numberOfLines={2}>
                {item.name ?? item.barcode}
              </Text>
              <Text style={{ color: palette.muted }}>{[item.brand, item.barcode].filter(Boolean).join(' · ')}</Text>
            </View>
            {item.score != null ? <Text style={[styles.score, { color: palette.text }]}>{item.score}</Text> : null}
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: spacing.lg, gap: spacing.md },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, fontSize: 16 },
  note: { textAlign: 'center', fontSize: 14, paddingVertical: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  body: { flex: 1, gap: 2 },
  name: { fontSize: 16, fontWeight: '500' },
  score: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
