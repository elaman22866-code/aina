import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, CenteredState, type IconName, Loading, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import { evidenceChecklist, type Incident, incidentTitle } from '@/lib/care/incident';
import { loadIncident } from '@/lib/care/store';
import { radius, spacing, usePalette } from '@/theme';

export const EOTINISH_URL = 'https://eotinish.gov.kz/';
export const CONSUMER_LAW_URL = 'https://adilet.zan.kz/rus/docs/Z100000274_';

/**
 * План действий по обращению, как в макете «Обращение и план действий»: четыре шага, две главные
 * кнопки (заявление в КСЭК и претензия продавцу) и полезные ссылки. Чего не хватает из доказательств —
 * сказано сверху, чтобы человек дособрал до похода в инстанции.
 */
export function CarePlanScreen({ id }: { id: string }) {
  const t = useT();
  const palette = usePalette();
  const [incident, setIncident] = useState<Incident | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadIncident(id)
        .then((found) => alive && setIncident(found))
        .catch(() => alive && setIncident(null));
      return () => {
        alive = false;
      };
    }, [id]),
  );

  if (incident === undefined) return <Loading />;
  if (incident === null) {
    return (
      <CenteredState title={t('careGone')}>
        <Button title={t('back')} onPress={() => router.back()} />
      </CenteredState>
    );
  }

  const missing = evidenceChecklist(incident).filter((item) => !item.done && !item.optional);
  const steps: { icon: IconName; title: string; text: string }[] = [
    { icon: 'business-outline', title: t('carePlanStep1'), text: t('carePlanStep1Text') },
    { icon: 'document-text-outline', title: t('carePlanStep2'), text: t('carePlanStep2Text') },
    { icon: 'time-outline', title: t('carePlanStep3'), text: t('carePlanStep3Text') },
    { icon: 'archive-outline', title: t('carePlanStep4'), text: t('carePlanStep4Text') },
  ];
  const openDoc = (kind: 'ksek' | 'claim') => router.push({ pathname: '/care/document/[id]', params: { id: incident.id, kind } });

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <ThemedText variant="title2">{incidentTitle(incident, t('careUntitled'))}</ThemedText>

      {missing.length ? (
        <Pressable
          onPress={() => router.push({ pathname: '/care/incident/[id]', params: { id: incident.id } })}
          accessibilityRole="button"
          style={[styles.missing, { backgroundColor: palette.attentionSoft }]}
        >
          <Ionicons name="information-circle" size={22} color={palette.attentionInk} />
          <ThemedText variant="subhead" color={palette.attentionInk} style={styles.flex}>
            {t('careEvidenceMissing', { items: missing.map((item) => t(`evidence_${item.key}`).toLowerCase()).join(', ') })}
          </ThemedText>
          <Ionicons name="chevron-forward" size={18} color={palette.attentionInk} />
        </Pressable>
      ) : null}

      <Card>
        {steps.map((step, index) => (
          <View key={step.title} style={styles.step}>
            <View style={[styles.number, { backgroundColor: palette.accent }]}>
              <ThemedText variant="headline" color={palette.onAccent}>
                {index + 1}
              </ThemedText>
            </View>
            <Ionicons name={step.icon} size={22} color={palette.accent} style={styles.stepIcon} />
            <View style={styles.flex}>
              <ThemedText variant="headline">{step.title}</ThemedText>
              <ThemedText variant="footnote" tone="muted">
                {step.text}
              </ThemedText>
            </View>
          </View>
        ))}
      </Card>

      <Button title={t('careDocKsek')} icon="business" onPress={() => openDoc('ksek')} />
      <Button title={t('careDocClaim')} icon="document-text" variant="secondary" onPress={() => openDoc('claim')} />
      <Button
        title={t('careEditIncident')}
        icon="create-outline"
        variant="plain"
        onPress={() => router.push({ pathname: '/care/incident/[id]', params: { id: incident.id } })}
      />

      <Card>
        <SectionTitle icon="book-outline" tint="blue">
          {t('careMaterials')}
        </SectionTitle>
        {[
          { label: t('careLawLink'), url: CONSUMER_LAW_URL },
          { label: t('careEotinishLink'), url: EOTINISH_URL },
        ].map((link) => (
          <Pressable
            key={link.url}
            onPress={() => Linking.openURL(link.url)}
            accessibilityRole="link"
            style={[styles.link, { backgroundColor: palette.accentSoft }]}
          >
            <Ionicons name="document-outline" size={18} color={palette.accentInk} />
            <ThemedText variant="subhead" color={palette.accentInk} style={styles.flex}>
              {link.label}
            </ThemedText>
            <Ionicons name="open-outline" size={16} color={palette.accentInk} />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  missing: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', padding: spacing.md, borderRadius: radius.md },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', paddingVertical: spacing.xs },
  number: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stepIcon: { marginTop: 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
