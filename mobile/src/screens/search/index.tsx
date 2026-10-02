import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ScreenHero } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { SERVER_ENABLED } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { normalizeBarcode, searchProducts } from '@/lib/products';
import type { ProductSummary } from '@/lib/types';
import { ListsScreen, ProductRow } from '@/screens/lists';
import { HERO_INK, radius, spacing, TOUCH_TARGET, typography, usePalette } from '@/theme';

const MIN_QUERY = 2;

/**
 * Поиск и «мои товары» на одной вкладке. Пока строка пуста, под ней история сканов
 * и избранное — экран не пустует и сразу учит, что здесь найдётся. Начали печатать — результаты.
 */
export function SearchScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [offline, setOffline] = useState(false);
  const [searched, setSearched] = useState(false);

  const trimmed = query.trim();
  const short = trimmed.length < MIN_QUERY;

  useEffect(() => {
    if (short) return;
    const q = trimmed;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const result = await searchProducts(q, profile.lang);
        if (!cancelled) {
          setItems(result.items);
          setOffline(result.offline);
        }
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setSearched(true);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, short, profile.lang]);

  // Введённый штрихкод можно сразу найти в Open Food Facts, даже если его нет среди сохранённых.
  const typedBarcode = normalizeBarcode(trimmed);
  const note = offline ? t('searchOffline') : !SERVER_ENABLED && !short ? t('searchLocal') : null;

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      {/* Поле поиска — прямо в градиентной шапке, как в реестре: белое на цветном. */}
      <ScreenHero title={t('tabSearch')} subtitle={t('heroSearchSubtitle')}>
        <View style={[styles.field, { backgroundColor: HERO_INK.field }]}>
          <Ionicons name="search" size={18} color={HERO_INK.fieldMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('searchPlaceholder')}
            placeholderTextColor={HERO_INK.fieldMuted}
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.input, { color: HERO_INK.fieldText }]}
            accessibilityLabel={t('searchPlaceholder')}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={spacing.md}
              accessibilityRole="button"
              accessibilityLabel={t('cancel')}
              style={styles.clear}
            >
              <Ionicons name="close-circle" size={18} color={HERO_INK.fieldMuted} />
            </Pressable>
          ) : null}
        </View>
      </ScreenHero>
      {note ? (
        <ThemedText variant="footnote" tone="muted" style={[styles.center, styles.note]}>
          {note}
        </ThemedText>
      ) : null}

      {typedBarcode ? (
        <Pressable
          style={({ pressed }) => [
            styles.barcode,
            { backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderColor: palette.border },
          ]}
          onPress={() => router.push({ pathname: '/barcode/[code]', params: { code: typedBarcode } })}
          accessibilityRole="button"
        >
          <Ionicons name="barcode-outline" size={22} color={palette.accent} />
          <ThemedText variant="callout" tone="accent" style={styles.grow}>
            {t('searchByBarcode', { code: typedBarcode })}
          </ThemedText>
          <Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>
      ) : null}

      {short ? (
        <ListsScreen />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListEmptyComponent={
            searched && !typedBarcode ? (
              <ThemedText tone="muted" style={[styles.center, styles.empty]}>
                {t('searchEmpty')}
              </ThemedText>
            ) : null
          }
          renderItem={({ item }) => (
            <ProductRow
              risk={item.overall}
              name={item.name ?? item.barcode ?? '—'}
              subtitle={[item.brand, item.barcode].filter(Boolean).join(' · ')}
              score={item.score}
              onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.id } })}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  note: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  // Только размер шрифта: lineHeight у однострочного поля на iOS сдвигает текст вверх.
  input: { fontSize: typography.callout.fontSize, flex: 1, paddingVertical: spacing.sm },
  clear: { minWidth: 24, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  barcode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: TOUCH_TARGET + spacing.sm,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1 },
  empty: { paddingVertical: spacing.xl },
});
