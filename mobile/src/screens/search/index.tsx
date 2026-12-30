import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeroGradient } from '@/components/gradient';
import { Icon } from '@/components/icon';
import { Illustration } from '@/components/illustration';
import { PressableScale } from '@/components/pressable-scale';
import { ProductRow, rowPosition } from '@/components/product-row';
import { ThemedText } from '@/components/themed-text';
import { CenteredState, SectionTitle } from '@/components/ui';
import { SERVER_ENABLED } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { CATEGORIES, type CategoryKey, categoryByKey } from '@/lib/categories';
import { normalizeBarcode, searchCategory, searchProducts } from '@/lib/products';
import { loadRecentQueries, saveRecentQueries, withRecentQuery } from '@/lib/recent-queries';
import type { ProductSummary } from '@/lib/types';
import { fontFor, radius, shadows, spacing, TOUCH_TARGET, typography, usePalette } from '@/theme';

const MIN_QUERY = 2;

/**
 * Поиск: открывается с «Главной» сразу с клавиатурой. Пока строка пуста — категории и недавние запросы,
 * начали печатать или выбрали категорию — результаты. Запрос запоминается, когда из результатов открыли
 * товар или нажали «Найти»: так в «Вы искали» не попадают обрывки слов.
 */
export function SearchScreen() {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { profile } = useProfile();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [offline, setOffline] = useState(false);
  const [searched, setSearched] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    loadRecentQueries().then(setRecent).catch(() => {});
  }, []);

  const trimmed = query.trim();
  const short = trimmed.length < MIN_QUERY;
  const browsing = category !== null || !short;

  useEffect(() => {
    if (!browsing) return;
    let cancelled = false;
    // Категорию показываем сразу; набранный текст — после паузы, чтобы не искать на каждую букву.
    const timer = setTimeout(
      async () => {
        try {
          const result = category
            ? { items: await searchCategory(categoryByKey(category)), offline: false }
            : await searchProducts(trimmed, profile.lang);
          if (!cancelled) {
            setItems(result.items);
            setOffline(result.offline);
          }
        } catch {
          if (!cancelled) setItems([]);
        } finally {
          if (!cancelled) setSearched(true);
        }
      },
      category ? 0 : 350,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, browsing, category, profile.lang]);

  function type(text: string) {
    setQuery(text);
    setCategory(null);
  }

  function pick(key: CategoryKey) {
    setSearched(false);
    setItems([]);
    setCategory(key);
    setQuery(t(categoryByKey(key).label));
  }

  function store(list: string[]) {
    setRecent(list);
    saveRecentQueries(list).catch(() => {});
  }

  function remember() {
    if (!category && !short) store(withRecentQuery(recent, trimmed));
  }

  // Введённый штрихкод можно сразу найти в Open Food Facts, даже если его нет среди сохранённых.
  const typedBarcode = category ? null : normalizeBarcode(trimmed);
  const note = offline ? t('searchOffline') : !SERVER_ENABLED && !short && !category ? t('searchLocal') : null;

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <View style={[styles.head, { paddingTop: insets.top + spacing.sm }]}>
        <HeroGradient />
        <View style={[styles.field, { backgroundColor: palette.surface, borderColor: palette.accent }]}>
          <Icon name="search" size={20} color={palette.accent} />
          <TextInput
            value={query}
            onChangeText={type}
            onSubmitEditing={remember}
            placeholder={t('searchPlaceholder')}
            placeholderTextColor={palette.muted}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.input, { color: palette.text }]}
            accessibilityLabel={t('searchPlaceholder')}
          />
          {query ? (
            <Pressable
              onPress={() => type('')}
              hitSlop={spacing.md}
              accessibilityRole="button"
              accessibilityLabel={t('searchClear')}
              style={styles.clear}
            >
              <Icon name="close-circle" size={20} color={palette.muted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          accessibilityRole="button"
          style={styles.cancel}
        >
          <ThemedText variant="callout" tone="accent" style={styles.bold}>
            {t('cancel')}
          </ThemedText>
        </Pressable>
      </View>

      {typedBarcode ? (
        <PressableScale
          style={[styles.barcode, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          onPress={() => router.push({ pathname: '/barcode/[code]', params: { code: typedBarcode } })}
          accessibilityRole="button"
        >
          <Icon name="barcode-outline" size={22} color={palette.accent} />
          <ThemedText variant="callout" tone="accent" style={styles.grow}>
            {t('searchByBarcode', { code: typedBarcode })}
          </ThemedText>
          <Icon name="forward" size={18} color={palette.muted} />
        </PressableScale>
      ) : null}

      {browsing ? (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.results}
          ListHeaderComponent={
            note ? (
              <ThemedText variant="footnote" tone="muted" style={styles.note}>
                {note}
              </ThemedText>
            ) : undefined
          }
          ListEmptyComponent={
            searched && !typedBarcode ? (
              <CenteredState illustration="empty-search" text={category ? t('categoryEmpty') : t('searchEmpty')} fill={false} />
            ) : undefined
          }
          renderItem={({ item, index }) => (
            <ProductRow
              risk={item.overall}
              name={item.name ?? item.barcode ?? '—'}
              subtitle={[item.brand, item.barcode].filter(Boolean).join(' · ')}
              score={item.score}
              image={item.image}
              barcode={item.barcode}
              href={{ pathname: '/product/[id]', params: { id: item.id } }}
              position={rowPosition(index, items.length)}
              onOpen={remember}
            />
          )}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.start} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <SectionTitle>{t('homeCategories')}</SectionTitle>
          <View style={styles.grid}>
            {CATEGORIES.map((item) => (
              <PressableScale
                key={item.key}
                onPress={() => pick(item.key)}
                accessibilityRole="button"
                accessibilityLabel={t(item.label)}
                lift
                style={[styles.category, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
              >
                {/* Картинки сняты на белом, как фото магазинов: в тёмной теме им нужна та же белая подложка. */}
                <View style={[styles.picture, { backgroundColor: palette.photoBackdrop }]}>
                  <Illustration name={`category-${item.key}`} size={62} />
                </View>
                <ThemedText variant="footnote" style={styles.categoryLabel} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                  {t(item.label)}
                </ThemedText>
              </PressableScale>
            ))}
          </View>

          {recent.length ? (
            <View style={styles.recent}>
              <SectionTitle action={{ label: t('searchClear'), onPress: () => store([]) }}>{t('searchRecent')}</SectionTitle>
              <View style={[styles.recentCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                {recent.map((item, index) => (
                  <Pressable
                    key={item}
                    onPress={() => type(item)}
                    accessibilityRole="button"
                    style={[
                      styles.recentRow,
                      index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
                    ]}
                  >
                    <Icon name="history" size={20} color={palette.muted} />
                    <ThemedText variant="callout" numberOfLines={1} style={styles.grow}>
                      {item}
                    </ThemedText>
                    <Icon name="arrowUpLeft" size={18} color={palette.muted} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.lg, paddingRight: spacing.sm, paddingBottom: spacing.md },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  // Только размер шрифта: lineHeight у однострочного поля на iOS сдвигает текст вверх. minWidth — для веба.
  input: { fontSize: typography.callout.fontSize, flex: 1, minWidth: 0, paddingVertical: spacing.sm, ...fontFor('400') },
  clear: { minWidth: 24, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  cancel: { minHeight: TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.sm },
  bold: { ...fontFor('600') },
  grow: { flex: 1 },
  note: { textAlign: 'center', paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  barcode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    minHeight: TOUCH_TARGET + spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  results: { paddingTop: spacing.md, paddingBottom: spacing.xxl * 2 },
  start: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xxl * 2, gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  category: {
    // Три в ряд: чуть меньше трети, остаток строки забирают промежутки.
    flexBasis: '30%',
    flexGrow: 1,
    alignItems: 'center',
    gap: spacing.xs + 2,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  picture: { padding: spacing.xs, borderRadius: radius.md },
  categoryLabel: { ...fontFor('600') },
  recent: { gap: spacing.sm, marginTop: spacing.sm },
  recentCard: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 50 },
});
