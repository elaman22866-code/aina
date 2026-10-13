import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { NewsChatRow, SourceAvatar } from '@/components/news';
import { PressableScale } from '@/components/pressable-scale';
import { Logo } from '@/components/logo';
import { HeroIconButton, ScreenHero } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { type IconName, SectionTitle } from '@/components/ui';
import { WatchAlerts } from '@/components/watch-alerts';
import { SERVER_ENABLED } from '@/constants';
import { useNews, useNewsSeen } from '@/hooks/use-news';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { CATEGORIES, type CategoryKey, categoryByKey } from '@/lib/categories';
import { formatDay, formatTime } from '@/lib/format';
import { dayStart, type NewsItem } from '@/lib/news';
import { normalizeBarcode, searchCategory, searchProducts } from '@/lib/products';
import type { ProductSummary } from '@/lib/types';
import { ListsScreen, ProductRow } from '@/screens/lists';
import { radius, shadows, spacing, type Tint, TOUCH_TARGET, typography, usePalette, useTints } from '@/theme';

const MIN_QUERY = 2;

/**
 * «Главная»: приветствие, поиск, категории и «мои товары» на одной вкладке, как в образцах.
 * Пока строка пуста — плитки категорий, под ними история сканов и избранное: экран не пустует
 * и сразу учит, что здесь найдётся. Начали печатать или выбрали категорию — результаты.
 */
export function SearchScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey | null>(null);
  const [items, setItems] = useState<ProductSummary[]>([]);
  const [offline, setOffline] = useState(false);
  const [searched, setSearched] = useState(false);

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

  // Введённый штрихкод можно сразу найти в Open Food Facts, даже если его нет среди сохранённых.
  const typedBarcode = category ? null : normalizeBarcode(trimmed);
  const note = offline ? t('searchOffline') : !SERVER_ENABLED && !short && !category ? t('searchLocal') : null;
  const firstName = profile.displayName?.trim().split(/\s+/)[0];

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScreenHero
        heading={<Logo size={38} tagline={t('homeTagline')} />}
        right={
          <View style={styles.heroButtons}>
            <HeroIconButton icon="notifications-outline" label={t('homeAlerts')} onPress={() => router.push('/alerts')} />
            <ProfileButton label={t('tabProfile')} initial={firstName?.[0]} />
          </View>
        }
      >
        <ThemedText variant="headline">
          {firstName ? t('homeGreetingName', { name: firstName }) : t('homeGreeting')} {t('homeSubtitle')}
        </ThemedText>
        <View style={[styles.field, shadows.card, { backgroundColor: palette.surface, borderColor: palette.glassBorder }]}>
          <Ionicons name="search" size={20} color={palette.muted} />
          <TextInput
            value={query}
            onChangeText={type}
            placeholder={t('searchPlaceholder')}
            placeholderTextColor={palette.muted}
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
              accessibilityLabel={t('cancel')}
              style={styles.clear}
            >
              <Ionicons name="close-circle" size={20} color={palette.muted} />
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
            shadows.card,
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

      {browsing ? (
        <FlatList
          data={items}
          keyExtractor={(p) => p.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={styles.results}
          ListEmptyComponent={
            searched && !typedBarcode ? (
              <ThemedText tone="muted" style={[styles.center, styles.empty]}>
                {category ? t('categoryEmpty') : t('searchEmpty')}
              </ThemedText>
            ) : null
          }
          renderItem={({ item }) => (
            <ProductRow
              risk={item.overall}
              name={item.name ?? item.barcode ?? '—'}
              subtitle={[item.brand, item.barcode].filter(Boolean).join(' · ')}
              score={item.score}
              image={item.image}
              barcode={item.barcode}
              onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.id } })}
            />
          )}
        />
      ) : (
        <ListsScreen
          header={
            <View style={styles.homeBlocks}>
              <ScanCard />
              <QuickTiles />
              <WatchAlerts />
              <CategoryStrip onPick={pick} />
              <NewsStrip />
            </View>
          }
        />
      )}
    </View>
  );
}

/**
 * Главное действие «Главной» — большая изумрудная карточка «Сканировать штрихкод», как в макете:
 * сканер остаётся сердцем приложения, а не одной из плиток. Ведёт на центральную вкладку сканера.
 */
function ScanCard() {
  const t = useT();
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${t('homeScanTitle')}. ${t('homeScanHint')}`}
      onPress={() => router.navigate('/')}
      style={[styles.scanCard, shadows.card, { backgroundColor: palette.accent }]}
    >
      <View style={styles.scanIcon}>
        <Ionicons name="scan" size={28} color={palette.onAccent} />
      </View>
      <View style={styles.grow}>
        <ThemedText variant="headline" color={palette.onAccent}>
          {t('homeScanTitle')}
        </ThemedText>
        <ThemedText variant="footnote" color={palette.onAccent} style={styles.scanHint}>
          {t('homeScanHint')}
        </ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={22} color={palette.onAccent} />
    </PressableScale>
  );
}

type Tile = { key: string; icon: IconName; tint: Tint; label: string; onPress: () => void };

/**
 * Быстрые разделы плитками по два в ряд, как в макете: помощь при отравлении и мои обращения
 * (AINA Care), HALAL, реестр нарушений, ИИ-помощник и новости. Значки — не-светофорные оттенки:
 * раздел не должен читаться как «хорошо» или «опасно».
 */
function QuickTiles() {
  const t = useT();
  const palette = usePalette();
  const tints = useTints();
  const tiles: Tile[] = [
    { key: 'care', icon: 'medkit-outline', tint: 'pink', label: t('tileCare'), onPress: () => router.push('/care') },
    {
      key: 'incidents',
      icon: 'folder-open-outline',
      tint: 'blue',
      label: t('tileIncidents'),
      onPress: () => router.push({ pathname: '/care', params: { section: 'incidents' } }),
    },
    { key: 'halal', icon: 'ribbon-outline', tint: 'teal', label: t('tileHalal'), onPress: () => router.push('/halal') },
    { key: 'registry', icon: 'shield-checkmark-outline', tint: 'violet', label: t('tileRegistry'), onPress: () => router.navigate('/registry') },
    { key: 'assistant', icon: 'sparkles-outline', tint: 'violet', label: t('tileAssistant'), onPress: () => router.navigate('/assistant') },
    { key: 'news', icon: 'newspaper-outline', tint: 'blue', label: t('tileNews'), onPress: () => router.push('/news') },
  ];
  return (
    <View style={styles.tiles}>
      {tiles.map((tile) => (
        <PressableScale
          key={tile.key}
          accessibilityRole="button"
          accessibilityLabel={tile.label}
          onPress={tile.onPress}
          scaleTo={0.96}
          style={[styles.quick, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={[styles.quickIcon, { backgroundColor: tints[tile.tint].soft }]}>
            <Ionicons name={tile.icon} size={22} color={tints[tile.tint].ink} />
          </View>
          <ThemedText variant="subhead" style={styles.quickLabel} numberOfLines={2}>
            {tile.label}
          </ThemedText>
        </PressableScale>
      ))}
    </View>
  );
}

/** Кнопка профиля в шапке — как аватар в правом верхнем углу образца: буква имени или силуэт. */
function ProfileButton({ label, initial }: { label: string; initial?: string }) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.navigate('/profile')}
      scaleTo={0.92}
      hitSlop={spacing.xs}
      style={[styles.avatar, shadows.card, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
    >
      {initial ? (
        <ThemedText variant="headline" color={palette.accentInk}>
          {initial.toUpperCase()}
        </ThemedText>
      ) : (
        <Ionicons name="person" size={20} color={palette.accentInk} />
      )}
    </PressableScale>
  );
}

/**
 * Категории — круглые плитки с эмодзи, как «Salads · Bowls · Smoothies» в образце. Эмодзи вместо
 * фотографий: живая «еда» без загрузки картинок, в любой теме. Подложки — не-светофорные оттенки.
 */
function CategoryStrip({ onPick }: { onPick: (key: CategoryKey) => void }) {
  const t = useT();
  const tints = useTints();
  return (
    <View style={styles.categories}>
      <View style={styles.categoriesTitle}>
        <SectionTitle>{t('homeCategories')}</SectionTitle>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {CATEGORIES.map((category) => (
          <PressableScale
            key={category.key}
            onPress={() => onPick(category.key)}
            accessibilityRole="button"
            accessibilityLabel={t(category.label)}
            scaleTo={0.94}
            style={styles.tile}
          >
            <View style={[styles.tileCircle, { backgroundColor: tints[category.tint].soft }]}>
              <Text style={styles.emoji} allowFontScaling={false} importantForAccessibility="no" accessibilityElementsHidden>
                {category.emoji}
              </Text>
            </View>
            <ThemedText variant="caption" style={styles.tileLabel} numberOfLines={2} maxFontSizeMultiplier={1.3}>
              {t(category.label)}
            </ThemedText>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

/**
 * Новости о продуктах в Казахстане — списком чатов, как в Telegram: общая лента и канал эксперта
 * Qaz Food Safety, у каждого последнее сообщение и число непрочитанных (свежее последнего открытия
 * ленты). Блок виден всегда: пока лента грузится — «Загружаем…», не загрузилась — сообщение и повтор
 * по нажатию (в разработке — с причиной), иначе новость о блоке не узнать.
 */
function NewsStrip() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const { feed, loading, refresh } = useNews();
  const clock = useNewsSeen();
  const items = feed?.items ?? [];
  const latest = items[0];
  const latestPost = items.find((item) => item.post);
  const unread = (list: NewsItem[]) => {
    if (!clock) return 0;
    // Ленту ещё не открывали — непрочитанными считаем новости последних суток, а не все 80.
    const since = clock.seenAt ?? clock.now - DAY;
    return list.filter((item) => item.publishedAt > since).length;
  };

  const when = (at: number) => {
    const day = dayStart(at);
    const today = dayStart(clock?.now ?? at);
    if (day === today) return formatTime(new Date(at), profile.lang);
    if (day === dayStart(today - DAY / 2)) return t('newsYesterday');
    return formatDay(new Date(at), profile.lang);
  };

  let placeholder: ReactNode = null;
  if (!items.length) {
    const failed = !loading && feed?.offline;
    placeholder = (
      <Pressable
        onPress={failed ? refresh : undefined}
        disabled={!failed}
        accessibilityRole={failed ? 'button' : undefined}
        style={[styles.newsPlaceholder, { backgroundColor: palette.surface, borderColor: palette.border }]}
      >
        {loading || !feed ? <ActivityIndicator color={palette.accent} /> : null}
        <ThemedText variant="footnote" tone="muted" style={styles.grow}>
          {loading || !feed ? t('newsLoading') : failed ? t('newsRetry') : t('newsEmpty')}
          {failed && __DEV__ && feed?.error ? `\n${feed.error}` : ''}
        </ThemedText>
      </Pressable>
    );
  }

  return (
    <View style={styles.categories}>
      <View style={styles.categoriesTitle}>
        <SectionTitle action={{ label: t('newsAll'), onPress: () => router.push('/news') }}>{t('newsHomeTitle')}</SectionTitle>
      </View>
      {placeholder ??
        (latest ? (
          <View style={[styles.chats, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <NewsChatRow
              avatar={<SourceAvatar source="news" icon="newspaper" tint="blue" size={CHAT_AVATAR} />}
              title={t('newsChatTitle')}
              time={when(latest.publishedAt)}
              sender={latest.source}
              text={latest.title}
              unread={unread(items)}
              onPress={() => router.push('/news')}
              accessibilityLabel={`${t('newsChatTitle')}. ${t('newsUnread', { n: unread(items) })}. ${latest.source}: ${latest.title}`}
            />
            {latestPost ? (
              <>
                <View style={[styles.chatDivider, { backgroundColor: palette.border }]} />
                <NewsChatRow
                  avatar={<SourceAvatar source={latestPost.source} size={CHAT_AVATAR} />}
                  title={latestPost.source}
                  time={when(latestPost.publishedAt)}
                  sender={latestPost.post?.author ?? latestPost.source}
                  text={latestPost.title}
                  unread={unread(items.filter((item) => item.post))}
                  onPress={() => router.push({ pathname: '/news', params: { tab: 'expert' } })}
                  accessibilityLabel={`${latestPost.source}, ${t('newsExpertAbout')}. ${latestPost.title}`}
                />
              </>
            ) : null}
          </View>
        ) : null)}
    </View>
  );
}

const DAY = 24 * 60 * 60 * 1000;
const CHAT_AVATAR = 52;
const TILE = 64;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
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
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    minHeight: TOUCH_TARGET + spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  grow: { flex: 1 },
  results: { paddingTop: spacing.lg, paddingBottom: spacing.xxl * 2 },
  empty: { paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  avatar: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeBlocks: { gap: spacing.xl },
  heroButtons: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  scanCard: {
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
  },
  scanIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  scanHint: { opacity: 0.9 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.lg },
  quick: {
    flexBasis: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    minHeight: 64,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  quickIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { flex: 1, fontWeight: '600' },
  categories: { gap: spacing.md },
  chats: { marginHorizontal: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  // Разделитель от текста, а не от края — как в списке чатов Telegram.
  chatDivider: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg + CHAT_AVATAR + spacing.md },
  newsPlaceholder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    minHeight: TOUCH_TARGET + spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  categoriesTitle: { paddingHorizontal: spacing.lg },
  strip: { paddingHorizontal: spacing.lg, gap: spacing.md },
  tile: { width: TILE + spacing.sm, alignItems: 'center', gap: spacing.xs },
  tileCircle: { width: TILE, height: TILE, borderRadius: TILE / 2, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 30, lineHeight: 36 },
  tileLabel: { textAlign: 'center', fontWeight: '600' },
});
