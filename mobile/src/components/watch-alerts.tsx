import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useNews } from '@/hooks/use-news';
import { useWatchAlerts } from '@/hooks/use-watch';
import { useT } from '@/i18n';
import { producerName, registryRecords } from '@/lib/registry';
import type { WatchAlert } from '@/lib/watch';
import { radius, shadows, spacing, usePalette } from '@/theme';

import { openNews } from './news';
import { ThemedText } from './themed-text';

const SHOWN = 3;

/**
 * «Проверьте свои товары» на «Главной»: производитель товара из истории или избранного есть в реестре
 * нарушений или бренд назван в новости о безопасности. Совпадение — по названию, поэтому оговорка
 * та же, что в карточке. Каждое предупреждение можно скрыть — насовсем.
 */
export function WatchAlerts() {
  const t = useT();
  const palette = usePalette();
  const { feed } = useNews();
  const { alerts, dismiss } = useWatchAlerts(feed?.items ?? []);
  if (!alerts.length) return null;

  return (
    <View style={styles.wrap}>
      {alerts.slice(0, SHOWN).map((alert) => (
        <AlertCard key={alert.key} alert={alert} onDismiss={() => dismiss(alert.key)} />
      ))}
      {alerts.length > SHOWN ? (
        <ThemedText variant="footnote" tone="muted" style={styles.more}>
          {t('watchMore', { count: alerts.length - SHOWN })}
        </ThemedText>
      ) : null}
      <ThemedText variant="caption" tone="muted" style={styles.more}>
        {t('registryNoticeCaveat')}
      </ThemedText>
      <View style={[styles.divider, { backgroundColor: palette.border }]} />
    </View>
  );
}

function AlertCard({ alert, onDismiss }: { alert: WatchAlert; onDismiss: () => void }) {
  const t = useT();
  const palette = usePalette();
  const names = alert.products
    .map((product) => product.name ?? product.barcode)
    .slice(0, 2)
    .join(', ');
  const mine = alert.products.length > 2 ? t('watchYoursMore', { names, count: alert.products.length - 2 }) : names;

  const open = () => {
    if (alert.kind === 'news') openNews(alert.news);
    else router.navigate({ pathname: '/registry', params: { producer: String(alert.producer), at: String(Date.now()) } });
  };

  let title: string;
  let line: string;
  if (alert.kind === 'news') {
    title = t('watchNewsTitle', { brand: alert.brand });
    line = alert.news.title;
  } else {
    const count = registryRecords().filter((record) => record.producer === alert.producer).length;
    title = t('watchRegistryTitle');
    line = t('registryNoticeLine', { name: producerName(alert.producer), count });
  }

  return (
    <View style={[styles.card, shadows.card, { backgroundColor: palette.surface, borderColor: palette.warning }]}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityHint={alert.kind === 'news' ? t('newsOpenHint') : t('registryNoticeOpen')} style={styles.body}>
        <Ionicons name={alert.kind === 'news' ? 'newspaper-outline' : 'alert-circle-outline'} size={22} color={palette.warning} />
        <View style={styles.text}>
          <ThemedText variant="headline">{title}</ThemedText>
          <ThemedText variant="subhead" numberOfLines={3}>
            {line}
          </ThemedText>
          <ThemedText variant="footnote" tone="muted" numberOfLines={2}>
            {t('watchYours', { names: mine })}
          </ThemedText>
          <ThemedText variant="subhead" tone="accent" style={styles.action}>
            {alert.kind === 'news' ? t('watchRead') : t('registryNoticeOpen')}
          </ThemedText>
        </View>
      </Pressable>
      <Pressable
        onPress={onDismiss}
        hitSlop={spacing.sm}
        accessibilityRole="button"
        accessibilityLabel={t('watchDismiss')}
        style={styles.close}
      >
        <Ionicons name="close" size={20} color={palette.muted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm, paddingHorizontal: spacing.lg },
  card: { flexDirection: 'row', borderRadius: radius.lg, borderWidth: 1 },
  body: { flex: 1, flexDirection: 'row', gap: spacing.md, padding: spacing.lg, paddingRight: 0 },
  text: { flex: 1, gap: spacing.xs },
  action: { fontWeight: '600' },
  close: { padding: spacing.md },
  more: { paddingHorizontal: spacing.xs },
  divider: { height: StyleSheet.hairlineWidth, marginTop: spacing.xs },
});
