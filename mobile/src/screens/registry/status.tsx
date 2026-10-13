import { Ionicons } from '@expo/vector-icons';
import { Linking, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/components/ui';
import { spacing } from '@/theme';

import { DashButton, Panel } from './parts';
import { useDash } from './use-dash';

/** Официальная страница Комитета санитарно-эпидемиологического контроля МЗ РК на gov.kz. */
export const KSEK_URL: Record<'ru' | 'kk' | 'en', string> = {
  ru: 'https://www.gov.kz/memleket/entities/ksek?lang=ru',
  kk: 'https://www.gov.kz/memleket/entities/ksek?lang=kk',
  en: 'https://www.gov.kz/memleket/entities/ksek?lang=en',
};

/**
 * Что значат записи реестра и чего в нём нет. Три состояния из ТЗ разведены явно:
 * подтверждённое нарушение (протокол испытаний, опубликованный КСЭК), неподтверждённые сообщения
 * (обращения людей — в реестр не попадают, AINA их не публикует и не рассылает) и отсутствие сведений
 * (записи нет — это не значит, что продукт безопасен). Внизу — переход к официальным публикациям.
 */
export function StatusPanel() {
  const { t, lang, colors } = useDash();
  const rows: { icon: IconName; color: string; bg: string; title: string; text: string }[] = [
    { icon: 'shield-checkmark', color: colors.good, bg: colors.goodSoft, title: t('registryStatusConfirmed'), text: t('registryStatusConfirmedText') },
    { icon: 'chatbubble-ellipses', color: colors.goldInk, bg: colors.goldSoft, title: t('registryStatusReports'), text: t('registryStatusReportsText') },
    { icon: 'help-circle', color: colors.muted, bg: colors.surfaceAlt, title: t('registryStatusNone'), text: t('registryStatusNoneText') },
  ];
  return (
    <Panel
      title={t('registryStatusTitle')}
      lead={t('registryStatusLead')}
      mark={colors.good}
      tools={<DashButton title={t('registryOfficial')} onPress={() => Linking.openURL(KSEK_URL[lang])} />}
    >
      {rows.map((row) => (
        <View key={row.title} style={styles.row}>
          <View style={[styles.icon, { backgroundColor: row.bg }]}>
            <Ionicons name={row.icon} size={18} color={row.color} />
          </View>
          <View style={styles.flex}>
            <ThemedText variant="subhead" color={colors.text} style={styles.bold}>
              {row.title}
            </ThemedText>
            <ThemedText variant="footnote" color={colors.muted}>
              {row.text}
            </ThemedText>
          </View>
        </View>
      ))}
    </Panel>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', paddingVertical: spacing.xs },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
