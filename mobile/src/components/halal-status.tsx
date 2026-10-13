import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { formatCertDate, HALAL_REGISTRY_URL, type HalalStatus } from '@/lib/halal';
import { radius, spacing, usePalette } from '@/theme';

/**
 * Статус халал товара — честно и с источником (lib/halal.ts). Ни один вариант не говорит
 * «Сертифицировано»: свидетельство Halal Damu выдаётся марке, отметка магазина — не подтверждение,
 * а отсутствие сведений не значит «не халал». Рядом всегда ссылка на реестр для самопроверки.
 */
export function HalalStatusCard({ status }: { status: HalalStatus }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();

  let look: { bg: string; ink: string; icon: IconName; title: string; text: string };
  if (status.kind === 'brand' && !status.expired) {
    look = { bg: palette.accentSoft, ink: palette.accentInk, icon: 'ribbon', title: t('halalBrandTitle'), text: t('halalBrandText', { holder: status.cert.holder }) };
  } else if (status.kind === 'brand') {
    look = {
      bg: palette.attentionSoft,
      ink: palette.attentionInk,
      icon: 'time',
      title: t('halalExpiredTitle'),
      text: t('halalExpiredText', { holder: status.cert.holder, date: formatCertDate(status.cert.validTo) }),
    };
  } else if (status.kind === 'label') {
    look = { bg: palette.beige, ink: palette.attentionInk, icon: 'pricetag', title: t('halalLabelTitle'), text: t('halalLabelText') };
  } else {
    look = { bg: palette.surfaceAlt, ink: palette.muted, icon: 'help-circle', title: t('halalUnknownTitle'), text: t('halalUnknownText') };
  }

  return (
    <View style={[styles.card, { backgroundColor: look.bg }]}>
      <View style={styles.head}>
        <Ionicons name={look.icon} size={22} color={look.ink} />
        <ThemedText variant="headline" color={look.ink} style={styles.flex}>
          {look.title}
        </ThemedText>
      </View>
      <ThemedText variant="subhead" color={look.ink}>
        {look.text}
      </ThemedText>
      {status.kind === 'brand' ? (
        <View style={styles.facts}>
          <Fact label={t('halalNumber')} value={`№ ${status.cert.number}`} ink={look.ink} />
          <Fact label={status.expired ? t('halalValidToExpired') : t('halalValidTo')} value={formatCertDate(status.cert.validTo)} ink={look.ink} />
          <Fact label={t('halalIssuer')} value={t('halalIssuerName')} ink={look.ink} />
          {status.labeled ? (
            <ThemedText variant="footnote" color={look.ink}>
              {t('halalAlsoLabeled')}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
      <Pressable onPress={() => Linking.openURL(HALAL_REGISTRY_URL[profile.lang])} accessibilityRole="link" style={styles.link} hitSlop={spacing.xs}>
        <ThemedText variant="subhead" color={look.ink} style={styles.linkText}>
          {t('halalOpenRegistry')}
        </ThemedText>
        <Ionicons name="open-outline" size={16} color={look.ink} />
      </Pressable>
    </View>
  );
}

function Fact({ label, value, ink }: { label: string; value: string; ink: string }) {
  return (
    <View style={styles.fact}>
      <ThemedText variant="footnote" color={ink} style={styles.factLabel}>
        {label}
      </ThemedText>
      <ThemedText variant="footnote" color={ink} style={styles.factValue}>
        {value}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  facts: { gap: spacing.xs, paddingTop: spacing.xs },
  fact: { flexDirection: 'row', gap: spacing.sm },
  factLabel: { width: 120, opacity: 0.85 },
  factValue: { flex: 1, fontWeight: '600' },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingTop: spacing.xs, alignSelf: 'flex-start' },
  linkText: { fontWeight: '700', textDecorationLine: 'underline' },
});
