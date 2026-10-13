import { Ionicons } from '@expo/vector-icons';
import { Linking, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { AlertCard } from '@/components/watch-alerts';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle, type IconName } from '@/components/ui';
import { useNews } from '@/hooks/use-news';
import { useProfile } from '@/hooks/use-profile';
import { useWatchAlerts } from '@/hooks/use-watch';
import { useT } from '@/i18n';
import { KSEK_URL } from '@/screens/registry/status';
import { radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

/**
 * AINA Alert: все предупреждения по товарам из истории и избранного, правила и настройки.
 * Правила из ТЗ видны прямо на экране: официальный источник — протокол КСЭК; новость СМИ подписана
 * и выключается; сообщения людей предупреждений не создают. Push-уведомлений в Expo Go нет —
 * проверка идёт при открытии приложения, экран так и говорит.
 */
export function AlertsScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const { feed } = useNews();
  const { alerts, hidden, dismiss, restore, settings, setSettings } = useWatchAlerts(feed?.items ?? []);

  const rules: { icon: IconName; text: string }[] = [
    { icon: 'shield-checkmark-outline', text: t('alertsRuleOfficial') },
    { icon: 'newspaper-outline', text: t('alertsRuleMedia') },
    { icon: 'people-outline', text: t('alertsRuleReports') },
    { icon: 'barcode-outline', text: t('alertsRuleBatch') },
  ];

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <View style={[styles.hero, { backgroundColor: palette.accentSoft }]}>
        <View style={[styles.heroIcon, { backgroundColor: palette.surface }]}>
          <Ionicons name="notifications" size={28} color={palette.accent} />
        </View>
        <View style={styles.flex}>
          <ThemedText variant="title3" color={palette.accentInk}>
            {t('alertsHeroTitle')}
          </ThemedText>
          <ThemedText variant="subhead" color={palette.accentInk}>
            {t('alertsHeroText')}
          </ThemedText>
        </View>
      </View>

      {alerts.length ? (
        alerts.map((alert) => <AlertCard key={alert.key} alert={alert} detailed onDismiss={() => dismiss(alert.key)} />)
      ) : (
        <Card>
          <View style={styles.row}>
            <Ionicons name="checkmark-circle-outline" size={24} color={palette.accent} />
            <ThemedText variant="body" style={styles.flex}>
              {t('alertsEmpty')}
            </ThemedText>
          </View>
          <ThemedText variant="footnote" tone="muted">
            {t('alertsEmptyHint')}
          </ThemedText>
        </Card>
      )}
      {hidden ? <Button title={t('alertsRestore', { count: hidden })} variant="secondary" onPress={restore} /> : null}

      <Card>
        <SectionTitle icon="options-outline" tint="teal">
          {t('alertsSettings')}
        </SectionTitle>
        <View style={[styles.switchRow, { borderBottomColor: palette.border }]}>
          <View style={styles.flex}>
            <ThemedText variant="body">{t('alertsOfficialSetting')}</ThemedText>
            <ThemedText variant="footnote" tone="muted">
              {t('alertsOfficialSettingHint')}
            </ThemedText>
          </View>
          <Switch value disabled accessibilityLabel={t('alertsOfficialSetting')} trackColor={{ true: palette.accent, false: palette.border }} />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.flex}>
            <ThemedText variant="body">{t('alertsMediaSetting')}</ThemedText>
            <ThemedText variant="footnote" tone="muted">
              {t('alertsMediaSettingHint')}
            </ThemedText>
          </View>
          <Switch
            value={settings.media}
            onValueChange={(media) => setSettings({ ...settings, media })}
            accessibilityLabel={t('alertsMediaSetting')}
            trackColor={{ true: palette.accent, false: palette.border }}
            ios_backgroundColor={palette.border}
          />
        </View>
        <ThemedText variant="footnote" tone="muted">
          {t('alertsPushNote')}
        </ThemedText>
      </Card>

      <Card>
        <SectionTitle icon="information-circle-outline" tint="blue">
          {t('alertsRulesTitle')}
        </SectionTitle>
        {rules.map((rule) => (
          <View key={rule.icon} style={styles.row}>
            <Ionicons name={rule.icon} size={20} color={palette.accent} />
            <ThemedText variant="subhead" style={styles.flex}>
              {rule.text}
            </ThemedText>
          </View>
        ))}
        <Button title={t('registryOfficial')} variant="secondary" icon="open-outline" onPress={() => Linking.openURL(KSEK_URL[profile.lang])} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  hero: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', padding: spacing.lg, borderRadius: radius.lg },
  heroIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'transparent',
  },
});
