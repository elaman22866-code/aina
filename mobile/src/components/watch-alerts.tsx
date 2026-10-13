import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useNews } from '@/hooks/use-news';
import { useWatchAlerts } from '@/hooks/use-watch';
import { useT } from '@/i18n';
import { isDangerous, producerName, registryRecords } from '@/lib/registry';
import { alertSource, producerProtocols, type WatchAlert } from '@/lib/watch';
import { radius, shadows, spacing, usePalette } from '@/theme';

import { openNews } from './news';
import { Pill } from './pill';
import { ThemedText } from './themed-text';

const SHOWN = 3;

/** «…среднегазированный.» → без точки в конце: дальше в строке идёт « · протокол». */
const trimEnd = (text: string) => text.replace(/[.\s]+$/, '');

/**
 * AINA Alert на «Главной»: производитель товара из истории или избранного есть в реестре нарушений
 * или бренд назван в новости о безопасности. Первые три — здесь, все и настройки — на экране `/alerts`.
 * Совпадение — по названию, поэтому оговорка та же, что в карточке. Каждое можно скрыть.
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
      <Pressable accessibilityRole="button" onPress={() => router.push('/alerts')} style={styles.all}>
        <ThemedText variant="subhead" tone="accent" style={styles.action}>
          {alerts.length > SHOWN ? t('alertsAllMore', { count: alerts.length - SHOWN }) : t('alertsAll')}
        </ThemedText>
      </Pressable>
      <ThemedText variant="caption" tone="muted" style={styles.more}>
        {t('registryNoticeCaveat')}
      </ThemedText>
      <View style={[styles.divider, { backgroundColor: palette.border }]} />
    </View>
  );
}

/** Метка источника: протокол КСЭК — официально; новость — сообщение СМИ, не подтверждение. */
export function AlertSourcePill({ alert }: { alert: WatchAlert }) {
  const t = useT();
  const palette = usePalette();
  return alertSource(alert) === 'official' ? (
    <Pill label={t('alertsOfficial')} icon="shield-checkmark" fill={palette.accentSoft} onFill={palette.accentInk} />
  ) : (
    <Pill label={t('alertsMedia')} icon="newspaper-outline" fill={palette.attentionSoft} onFill={palette.attentionInk} />
  );
}

/**
 * Одно предупреждение. `detailed` — на экране AINA Alert: последние протоколы производителя
 * и напоминание сверить партию — в выгрузке КСЭК номера партии нет.
 */
export function AlertCard({ alert, onDismiss, detailed }: { alert: WatchAlert; onDismiss: () => void; detailed?: boolean }) {
  const t = useT();
  const palette = usePalette();
  const names = alert.products
    .map((product) => product.name ?? product.barcode)
    .slice(0, 2)
    .join(', ');
  const mine = alert.products.length > 2 ? t('watchYoursMore', { names, count: alert.products.length - 2 }) : names;
  const official = alert.kind === 'registry';
  const protocols = official ? producerProtocols(alert.producer, registryRecords(), isDangerous) : null;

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
    title = t('watchRegistryTitle');
    line = t('registryNoticeLine', { name: producerName(alert.producer), count: protocols?.total ?? 0 });
  }
  // Сообщение СМИ — не подтверждение: рамка у него обычная, цветная — только у протокола КСЭК.
  const tone = official ? palette.warning : palette.attentionInk;

  return (
    <View style={[styles.card, shadows.card, { backgroundColor: palette.surface, borderColor: official ? tone : palette.border }]}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityHint={official ? t('registryNoticeOpen') : t('newsOpenHint')}
        style={styles.body}
      >
        <Ionicons name={official ? 'alert-circle-outline' : 'newspaper-outline'} size={22} color={tone} />
        <View style={styles.text}>
          <AlertSourcePill alert={alert} />
          <ThemedText variant="headline">{title}</ThemedText>
          <ThemedText variant="subhead" numberOfLines={detailed ? undefined : 3}>
            {line}
          </ThemedText>
          <ThemedText variant="footnote" tone="muted" numberOfLines={detailed ? undefined : 2}>
            {t('watchYours', { names: mine })}
          </ThemedText>
          {detailed && protocols?.latest.length ? (
            <View style={[styles.protocols, { borderColor: palette.border }]}>
              {protocols.latest.map((item) => (
                <ThemedText key={`${item.protocol}-${item.product}`} variant="footnote">
                  {item.protocol
                    ? t('alertsProtocolLine', { year: item.year, product: trimEnd(item.product), protocol: item.protocol })
                    : t('alertsProductLine', { year: item.year, product: trimEnd(item.product) })}
                  {item.dangerous ? ` · ${t('alertsDangerous')}` : ''}
                </ThemedText>
              ))}
            </View>
          ) : null}
          {detailed ? (
            <ThemedText variant="footnote" tone="muted">
              {official ? t('alertsBatchNote') : t('alertsMediaNote')}
            </ThemedText>
          ) : null}
          <ThemedText variant="subhead" tone="accent" style={styles.action}>
            {official ? t('registryNoticeOpen') : t('watchRead')}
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
  all: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xs },
  more: { paddingHorizontal: spacing.xs },
  protocols: { gap: 2, borderLeftWidth: 2, paddingLeft: spacing.sm, marginVertical: spacing.xs },
  divider: { height: StyleSheet.hairlineWidth, marginTop: spacing.xs },
});
