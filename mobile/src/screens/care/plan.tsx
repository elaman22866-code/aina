import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { CheckRow } from '@/components/care';
import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, CenteredState, type IconName, Loading, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { documentText } from '@/lib/care/documents';
import { evidenceChecklist, evidenceProgress, type Incident, incidentTitle } from '@/lib/care/incident';
import { loadIncident } from '@/lib/care/store';
import { radius, spacing, usePalette } from '@/theme';

export const EOTINISH_URL = 'https://eotinish.gov.kz/';
export const CONSUMER_LAW_URL = 'https://adilet.zan.kz/rus/docs/Z100000274_';

/**
 * План действий по обращению: доказательства с фото (видно, чего не хватает до похода в инстанции),
 * два документа — заявление в КСЭК и претензия продавцу, четыре шага и полезные ссылки.
 */
export function CarePlanScreen({ id }: { id: string }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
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

  const steps: { icon: IconName; title: string; text: string }[] = [
    { icon: 'business-outline', title: t('carePlanStep1'), text: t('carePlanStep1Text') },
    { icon: 'document-text-outline', title: t('carePlanStep2'), text: t('carePlanStep2Text') },
    { icon: 'time-outline', title: t('carePlanStep3'), text: t('carePlanStep3Text') },
    { icon: 'archive-outline', title: t('carePlanStep4'), text: t('carePlanStep4Text') },
  ];
  const edit = () => router.push({ pathname: '/care/incident/[id]', params: { id: incident.id } });
  const openDoc = (kind: 'ksek' | 'claim') => router.push({ pathname: '/care/document/[id]', params: { id: incident.id, kind } });

  // Оба текста одним сообщением; уходит только то, что человек сам отправит через системное меню.
  const shareDocs = () => {
    const message = (['ksek', 'claim'] as const).map((kind) => documentText(kind, incident, profile.lang, new Date())).join('\n\n———\n\n');
    Share.share({ message }).catch(() => {});
  };

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <ThemedText variant="title2">{incidentTitle(incident, t('careUntitled'))}</ThemedText>

      <Card>
        <View style={styles.evidenceHead}>
          <ThemedText variant="headline" style={styles.flex}>
            {t('careSectionEvidence')}
          </ThemedText>
          <ThemedText variant="subhead" tone="muted">
            {t('careCollected', evidenceProgress(incident))}
          </ThemedText>
        </View>
        <View style={styles.evidence}>
          <View style={styles.flex}>
            {evidenceChecklist(incident).map((item) => (
              <CheckRow key={item.key} done={item.done} label={t(`evidence_${item.key}`)} />
            ))}
          </View>
          {incident.photos.length ? (
            <View style={styles.photos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {incident.photos.slice(-2).map((photo) => (
                <Image key={photo.id} source={{ uri: photo.uri }} style={[styles.photo, { borderColor: palette.border }]} contentFit="cover" />
              ))}
            </View>
          ) : null}
        </View>
        <Button title={t('careAddPhotoButton')} icon="camera" variant="secondary" onPress={edit} />
      </Card>

      <SectionTitle>{t('careWhereTo')}</SectionTitle>
      <DocCard
        icon="document"
        title={t('careKsekCard')}
        text={t('careKsekCardText')}
        background={palette.accentSoft}
        ink={palette.accentInk}
        onPress={() => openDoc('ksek')}
      />
      <DocCard
        icon="scales"
        title={t('careClaimCard')}
        text={t('careClaimCardText')}
        background={palette.blueSoft}
        ink={palette.blueInk}
        onPress={() => openDoc('claim')}
      />
      <Button title={t('careShareDocs')} icon="share" variant="secondary" onPress={shareDocs} />

      <Card>
        {steps.map((step, index) => (
          <View key={step.title} style={styles.step}>
            <View style={[styles.number, { backgroundColor: palette.accent }]}>
              <ThemedText variant="headline" color={palette.onAccent}>
                {index + 1}
              </ThemedText>
            </View>
            <Icon name={step.icon} size={22} color={palette.accent} style={styles.stepIcon} />
            <View style={styles.flex}>
              <ThemedText variant="headline">{step.title}</ThemedText>
              <ThemedText variant="footnote" tone="muted">
                {step.text}
              </ThemedText>
            </View>
          </View>
        ))}
      </Card>

      <Button
        title={t('careEditIncident')}
        icon="create-outline"
        variant="plain"
        onPress={edit}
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
            <Icon name="document-outline" size={18} color={palette.accentInk} />
            <ThemedText variant="subhead" color={palette.accentInk} style={styles.flex}>
              {link.label}
            </ThemedText>
            <Icon name="open-outline" size={16} color={palette.accentInk} />
          </Pressable>
        ))}
      </Card>
      <ThemedText variant="footnote" tone="muted" style={styles.center}>
        {t('careOnPhoneOnly')}
      </ThemedText>
    </ScrollView>
  );
}

/** Документ — большой карточкой: что это и что с ним делать, без перехода. */
function DocCard({
  icon,
  title,
  text,
  background,
  ink,
  onPress,
}: {
  icon: IconName;
  title: string;
  text: string;
  background: string;
  ink: string;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${text}`}
      onPress={onPress}
      scaleTo={0.985}
      style={[styles.doc, { backgroundColor: background }]}
    >
      <Icon name={icon} size={30} color={ink} />
      <View style={styles.flex}>
        <ThemedText variant="headline">{title}</ThemedText>
        <ThemedText variant="subhead" color={palette.text}>
          {text}
        </ThemedText>
      </View>
      <Icon name="forward" size={20} color={ink} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  evidenceHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  evidence: { flexDirection: 'row', gap: spacing.md },
  photos: { gap: spacing.sm },
  photo: { width: 84, height: 84, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth },
  doc: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', paddingVertical: spacing.xs },
  number: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  stepIcon: { marginTop: 4 },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
});
