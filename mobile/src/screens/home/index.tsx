import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CareBadge, HalalBadge, RegistryBadge, RobotBadge, ScanGlyph } from '@/components/color-icons';
import { BrandGradient, HeroGradient } from '@/components/gradient';
import { Icon } from '@/components/icon';
import { Logo } from '@/components/logo';
import { NewsStrip } from '@/components/news-strip';
import { PressableScale } from '@/components/pressable-scale';
import { productHref, ProductRow, rowPosition } from '@/components/product-row';
import { ThemedText } from '@/components/themed-text';
import { SectionTitle } from '@/components/ui';
import type { Lang } from '@/constants';
import { useNews } from '@/hooks/use-news';
import { useProfile } from '@/hooks/use-profile';
import { useWatchAlerts } from '@/hooks/use-watch';
import { useT } from '@/i18n';
import { listScans } from '@/lib/db';
import { formatDay } from '@/lib/format';
import { greetingKey } from '@/lib/greeting';
import { latestPerProduct } from '@/lib/history';
import { timeAgo } from '@/lib/time-ago';
import type { ScanRecord } from '@/lib/types';
import { fontFor, radius, shadows, spacing, TOUCH_TARGET, usePalette, useScheme } from '@/theme';

const RECENT = 3;
const LEAVES = 168;

/**
 * «Главная» — по картинке пользователя (29.12.2026): приветствие по времени суток, поиск, главное действие —
 * сканировать, четыре раздела и последние проверки. Категории — на экране поиска, вся история — своя вкладка.
 */
export function HomeScreen() {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const dark = useScheme() === 'dark';
  const { profile } = useProfile();
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [now, setNow] = useState(() => new Date());

  // Время обновляется при каждом возвращении на вкладку: «Доброе утро» не должно дожить до вечера.
  useFocusEffect(
    useCallback(() => {
      setNow(new Date());
      listScans(30).then(setScans).catch(() => {});
    }, []),
  );

  const recent = latestPerProduct(scans).slice(0, RECENT);
  const firstName = profile.displayName?.trim().split(/\s+/)[0];
  const greeting = t(greetingKey(now.getHours()));

  const ago = (iso: string) => {
    const date = new Date(iso);
    const value = timeAgo(date, now);
    switch (value.kind) {
      case 'now':
        return t('agoNow');
      case 'minutes':
        return t('agoMinutes', { n: value.n });
      case 'hours':
        return t('agoHours', { n: value.n });
      case 'yesterday':
        return t('agoYesterday');
      default:
        return formatDay(date, profile.lang);
    }
  };

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <View style={[styles.top, { paddingTop: insets.top + spacing.md }]}>
        <HeroGradient />
        {/* Листья — украшение за текстом, для диктора скрыты. */}
        <View
          style={[styles.leaves, { top: insets.top + 44, opacity: dark ? 0.55 : 1 }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Image source={require('../../../assets/images/3d/leaves.png')} style={styles.leavesImage} contentFit="contain" />
        </View>

        <View style={styles.brandRow}>
          <Logo size={50} tagline={t('homeTagline')} />
          <LangSwitch />
        </View>

        <View style={styles.greeting}>
          <ThemedText variant="title1" accessibilityRole="header">
            {firstName ? t('homeGreetingName', { greeting, name: firstName }) : t('homeGreeting', { greeting })}
          </ThemedText>
          <ThemedText variant="subhead" tone="muted">
            {t('homeSubtitle')}
          </ThemedText>
        </View>

        <PressableScale
          accessibilityRole="search"
          accessibilityLabel={t('homeSearch')}
          onPress={() => router.push('/search')}
          scaleTo={0.985}
          style={[styles.search, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Icon name="search" size={22} color={palette.muted} />
          <ThemedText variant="callout" tone="muted">
            {t('homeSearch')}
          </ThemedText>
        </PressableScale>
      </View>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('homeScanTitle')}
        onPress={() => router.navigate('/scanner')}
        style={[styles.scan, shadows.float, { backgroundColor: palette.buttonTo }]}
      >
        <BrandGradient radius={radius.xl} />
        <ScanGlyph size={50} color={palette.onButton} />
        <ThemedText variant="title3" color={palette.onButton} style={styles.scanTitle}>
          {t('homeScanTitle')}
        </ThemedText>
        <Icon name="forward" size={24} color={palette.onButton} />
      </PressableScale>

      <View style={styles.tiles}>
        <View style={styles.tileRow}>
          <Tile icon={<HalalBadge />} label={t('tileHalal')} hint={t('tileHalalHint')} onPress={() => router.push('/halal')} />
          <Tile icon={<CareBadge />} label={t('careTitle')} hint={t('careHeroTitle')} onPress={() => router.push('/care')} />
        </View>
        <View style={styles.tileRow}>
          <Tile icon={<RegistryBadge />} label={t('tileRegistry')} hint={t('tileRegistryHint')} onPress={() => router.push('/registry')} />
          <Tile icon={<RobotBadge />} label={t('tileAssistant')} hint={t('asstEmptyTitle')} onPress={() => router.push('/assistant')} />
        </View>
      </View>

      <AlertsBanner />

      <View style={styles.block}>
        <View style={styles.blockTitle}>
          <SectionTitle action={recent.length ? { label: t('newsAll'), onPress: () => router.navigate('/history') } : undefined}>
            {t('homeRecent')}
          </SectionTitle>
        </View>
        {recent.length ? (
          <View>
            {recent.map((scan, index) => (
              <ProductRow
                key={scan.id}
                risk={scan.risk ?? 'unknown'}
                name={scan.name ?? scan.barcode ?? '—'}
                barcode={scan.barcode}
                score={scan.score}
                subtitle={scan.submission_id && !scan.product_id ? t('historyPending') : undefined}
                trailing={ago(scan.scanned_at)}
                href={productHref(scan.product_id, scan.barcode)}
                position={rowPosition(index, recent.length)}
              />
            ))}
          </View>
        ) : (
          <View style={[styles.empty, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <ThemedText variant="subhead" tone="muted">
              {t('homeRecentEmpty')}
            </ThemedText>
          </View>
        )}
      </View>

      <NewsStrip />
    </ScrollView>
  );
}

function Tile({ icon, label, hint, onPress }: { icon: ReactNode; label: string; hint: string; onPress: () => void }) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      onPress={onPress}
      lift
      style={[styles.tile, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      {icon}
      <ThemedText variant="subhead" style={styles.tileLabel} numberOfLines={2}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

/** Есть предупреждения по товарам из истории — одна строка, подробности на вкладке «Уведомления». */
function AlertsBanner() {
  const t = useT();
  const palette = usePalette();
  const { feed } = useNews();
  const { alerts } = useWatchAlerts(feed?.items ?? []);
  if (!alerts.length) return null;
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={() => router.navigate('/alerts')}
      style={[styles.alerts, { backgroundColor: palette.attentionSoft }]}
    >
      <Icon name="alert" size={22} color={palette.attentionInk} />
      <ThemedText variant="subhead" color={palette.attentionInk} style={styles.alertsText}>
        {t('homeAlertsCount', { count: alerts.length })}
      </ThemedText>
      <Icon name="forward" size={18} color={palette.attentionInk} />
    </PressableScale>
  );
}

const SHORT: Record<Lang, string> = { kk: 'KZ', ru: 'RU', en: 'EN' };

/** Казахский и русский — в одно касание; английский включается в профиле и тогда виден третьим. */
function LangSwitch() {
  const t = useT();
  const palette = usePalette();
  const { profile, setLang } = useProfile();
  const langs: Lang[] = profile.lang === 'en' ? ['kk', 'ru', 'en'] : ['kk', 'ru'];
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('interfaceLanguage')}
      style={[styles.langs, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      {langs.map((lang) => {
        const active = profile.lang === lang;
        return (
          <PressableScale
            key={lang}
            accessibilityRole="radio"
            accessibilityLabel={SHORT[lang]}
            accessibilityState={{ selected: active }}
            onPress={() => setLang(lang)}
            hitSlop={{ top: 8, bottom: 8 }}
            scaleTo={0.94}
            style={[styles.lang, active && { backgroundColor: palette.buttonTo }]}
          >
            <ThemedText variant="footnote" color={active ? palette.onButton : palette.text} style={styles.langText} maxFontSizeMultiplier={1.2}>
              {SHORT[lang]}
            </ThemedText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: spacing.xxl * 2, gap: spacing.lg },
  top: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  leaves: { position: 'absolute', right: -14 },
  leavesImage: { width: LEAVES, height: LEAVES },
  brandRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  // Справа — листья: текст не заходит на них.
  greeting: { gap: spacing.xs, paddingRight: 104, paddingTop: spacing.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 52,
    paddingHorizontal: spacing.lg + 2,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  scan: {
    marginHorizontal: spacing.lg,
    minHeight: 92,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    borderRadius: radius.xl,
  },
  scanTitle: { flex: 1, ...fontFor('700') },
  tiles: { paddingHorizontal: spacing.lg, gap: spacing.md },
  tileRow: { flexDirection: 'row', gap: spacing.md },
  tile: {
    flex: 1,
    minHeight: 104,
    padding: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tileLabel: { textAlign: 'center', ...fontFor('600') },
  alerts: {
    marginHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET + spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
  },
  alertsText: { flex: 1, ...fontFor('600') },
  block: { gap: spacing.sm },
  blockTitle: { paddingHorizontal: spacing.lg },
  empty: { marginHorizontal: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  langs: { flexDirection: 'row', padding: 3, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth },
  lang: { minWidth: 40, height: 30, paddingHorizontal: spacing.sm, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  langText: { ...fontFor('700') },
});
