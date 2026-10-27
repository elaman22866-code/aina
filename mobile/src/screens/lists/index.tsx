import { type Href, Link, router, useFocusEffect } from 'expo-router';
import { type ReactElement, useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ProductThumb } from '@/components/product-thumb';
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
import { fontFor, radius, shadows, spacing, usePalette } from '@/theme';

type Tab = 'scans' | 'favorites';

/**
 * Просмотренное и сохранённое. Оба списка живут на телефоне и работают без сети.
 * Своей вкладки у них нет: это то, что видно на «Главной», пока строка поиска пуста.
 * `header` — блок над переключателем (категории «Главной»): он прокручивается вместе со списком.
 */
export function ListsScreen({ header }: { header?: ReactElement }) {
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

  const top = (
    <View style={styles.top}>
      {header}
      <View style={styles.tabs}>
        <TabBar<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'scans', label: t('listsScans') },
            { value: 'favorites', label: t('listsFavorites') },
          ]}
        />
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      {tab === 'scans' ? (
        <ScanList scans={scans} header={top} refreshing={refreshing} onRefresh={refresh} />
      ) : (
        <FavoriteList favorites={favorites} header={top} onChanged={load} />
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
      ListEmptyComponent={<EmptyState illustration="empty-history" title={t('listsScans')} text={t('historyEmpty')} fill={false} />}
      contentContainerStyle={styles.listContent}
      stickySectionHeadersEnabled={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.accent} colors={[palette.accent]} />}
      renderSectionHeader={({ section }) => (
        <View style={[styles.dayHeader, { backgroundColor: palette.background }]}>
          <ThemedText variant="headline" accessibilityRole="header">
            {section.title}
          </ThemedText>
        </View>
      )}
      renderItem={({ item }) => (
        <ProductRow
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode ?? '—'}
          barcode={item.barcode}
          subtitle={
            formatTime(new Date(item.scanned_at), profile.lang) +
            (item.submission_id && !item.product_id ? ` · ${t('historyPending')}` : '')
          }
          score={item.score}
          href={productHref(item.product_id, item.barcode)}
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
          action={{ title: t('tabScanner'), onPress: () => router.push('/(tabs)') }}
          fill={false}
        />
      }
      contentContainerStyle={styles.listContent}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onChanged} tintColor={palette.accent} colors={[palette.accent]} />}
      renderItem={({ item }) => (
        <ProductRow
          risk={item.risk ?? 'unknown'}
          name={item.name ?? item.barcode}
          barcode={item.barcode}
          subtitle={formatDateTime(new Date(item.added_at), profile.lang)}
          score={item.score}
          href={productHref(item.product_id, item.barcode)}
        />
      )}
    />
  );
}

/**
 * Строка товара в списках и в результатах поиска — белая карточка, как в образце: фото слева,
 * название и подпись, оценка «таблеткой» справа. Точка светофора — в углу фото; она дублирует
 * оценку, а для экранного диктора вердикт проговаривается словами — цвет не единственный носитель.
 * `risk: null` — товар ещё не оценивали: точки нет вовсе (серая значила бы «мало данных»).
 */
export function ProductRow({
  risk,
  name,
  subtitle,
  score,
  image,
  barcode,
  href,
}: {
  risk: Risk | null;
  name: string;
  subtitle: string;
  score: number | null;
  /** Фото, если уже известно; иначе ищется в каталоге по штрихкоду */
  image?: string | null;
  barcode?: string | null;
  /** Куда ведёт строка. null — товар не открыть (нет ни id, ни штрихкода). */
  href: Href | null;
}) {
  const t = useT();
  const palette = usePalette();
  const verdict = risk ? `. ${t(riskLabelKey(risk))}` : '';
  // Нажатие отслеживаем сами: Slot ссылки (Link asChild) не понимает стиль-функцию `({ pressed }) => …` —
  // с ней строка теряла раскладку.
  const [pressed, setPressed] = useState(false);
  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${subtitle}${verdict}${score != null ? `, ${t('fitScore', { score })}` : ''}`}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      // Плоский объект, а не массив: Slot ссылки (Link asChild) массив стилей не принимает.
      style={StyleSheet.flatten([
        styles.row,
        shadows.card,
        { backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderColor: palette.border },
      ])}
    >
      <View>
        {/* Миниатюра — источник зум-перехода iOS 18+: она «вырастает» в блюдо на сцене карточки.
            На других платформах Link.AppleZoom ничего не меняет. */}
        {href ? (
          <Link.AppleZoom>
            <View>
              <ProductThumb uri={image} barcode={barcode} size={56} />
            </View>
          </Link.AppleZoom>
        ) : (
          <ProductThumb uri={image} barcode={barcode} size={56} />
        )}
        {risk ? (
          <View style={[styles.dot, { borderColor: palette.surface }]}>
            <RiskDot risk={risk} size={12} />
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <ThemedText variant="callout" numberOfLines={2} style={styles.name}>
          {name}
        </ThemedText>
        <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
          {subtitle}
        </ThemedText>
      </View>
      {score != null ? <ScorePill score={score} risk={risk ?? 'unknown'} /> : null}
      <Icon name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
  // Link с asChild: переход делает сам Link (это нужно зуму), Pressable отвечает только за вид нажатия.
  return href ? (
    <Link href={href} asChild>
      {row}
    </Link>
  ) : (
    row
  );
}

/** Адрес карточки: по id товара, а для ещё не найденного — по штрихкоду. */
export function productHref(productId: string | null, barcode: string | null): Href | null {
  if (productId) return { pathname: '/product/[id]', params: { id: productId } };
  if (barcode) return { pathname: '/barcode/[code]', params: { code: barcode } };
  return null;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { gap: spacing.lg, paddingTop: spacing.lg },
  tabs: { paddingHorizontal: spacing.lg },
  listContent: { paddingBottom: spacing.xxl * 2 },
  dayHeader: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    paddingRight: spacing.md,
    minHeight: 72,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dot: { position: 'absolute', right: -3, bottom: -3, borderWidth: 2, borderRadius: 8 },
  body: { flex: 1, gap: 2 },
  name: { ...fontFor('600') },
});
