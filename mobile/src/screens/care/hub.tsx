import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { EmergencyCallBar, UrgentSigns } from '@/components/care';
import { Chips } from '@/components/chips';
import { HeroGradient } from '@/components/gradient';
import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { ScreenHeader } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { Button, type IconName, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { evidenceProgress, type Incident, incidentTitle } from '@/lib/care/incident';
import { loadIncidents, startIncident } from '@/lib/care/store';
import { HUB_SYMPTOMS, type HubSymptom } from '@/lib/care/triage';
import { formatDay } from '@/lib/format';
import { radius, shadows, spacing, usePalette } from '@/theme';

import { useSymptomLabel } from './symptom-label';

/**
 * AINA Care — помощь при подозрении на пищевое отравление. Первый шаг — сразу здесь: отметить, что беспокоит,
 * и «Далее» к оценке состояния. Тревожные признаки и 103 / 112 видны без анкеты: если человеку плохо,
 * ему не нужно ничего заполнять, чтобы позвонить. Ниже — обращения с доказательствами.
 */
export function CareHubScreen({ scrollToIncidents }: { scrollToIncidents?: boolean }) {
  const t = useT();
  const palette = usePalette();
  const label = useSymptomLabel();
  const { profile } = useProfile();
  const [symptoms, setSymptoms] = useState<HubSymptom[]>([]);
  const [incidents, setIncidents] = useState<Incident[] | null>(null);
  const [incidentsY, setIncidentsY] = useState(0);
  const [scroller, setScroller] = useState<ScrollViewInstance | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      loadIncidents()
        .then((list) => alive && setIncidents(list))
        .catch(() => alive && setIncidents([]));
      return () => {
        alive = false;
      };
    }, []),
  );

  const startNew = async () => {
    const id = await startIncident();
    router.push({ pathname: '/care/incident/[id]', params: { id } });
  };

  const toggle = (code: HubSymptom) =>
    setSymptoms((list) => (list.includes(code) ? list.filter((item) => item !== code) : [...list, code]));

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <ScreenHeader title={t('careTitle')} />
      <ScrollView
        ref={setScroller}
        contentContainerStyle={styles.content}
        onContentSizeChange={() => {
          if (scrollToIncidents && incidentsY > 0) scroller?.scrollTo({ y: incidentsY, animated: false });
        }}
      >
        <View style={[styles.banner, { backgroundColor: palette.accentSoft }]}>
          <HeroGradient from={palette.heroTo} to={palette.accentSoft} />
          <View style={styles.bannerText}>
            <ThemedText variant="title2" accessibilityRole="header">
              {t('careHeroTitle')}
            </ThemedText>
            <ThemedText variant="subhead" tone="muted">
              {t('careBannerText')}
            </ThemedText>
          </View>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Image source={require('../../../assets/images/3d/care-shield.png')} style={styles.shield} contentFit="contain" />
          </View>
        </View>

        <View style={styles.section}>
          <SectionTitle>{t('careWhatBothers')}</SectionTitle>
          <Chips codes={HUB_SYMPTOMS} selected={symptoms} label={label} onToggle={toggle} />
        </View>

        <UrgentSigns />
        <EmergencyCallBar />

        <Button
          title={t('careNext')}
          onPress={() => router.push({ pathname: '/care/check', params: symptoms.length ? { symptoms: symptoms.join(',') } : {} })}
        />

        <View onLayout={(event) => setIncidentsY(event.nativeEvent.layout.y)} style={styles.section}>
          <SectionTitle>{t('careIncidents')}</SectionTitle>
          <LinkCard icon="document" title={t('careNewIncident')} hint={t('careNewIncidentHint')} onPress={startNew} />
          {(incidents ?? []).map((incident) => (
            <LinkCard
              key={incident.id}
              icon="folder"
              title={incidentTitle(incident, t('careUntitled'))}
              hint={`${formatDay(new Date(incident.updatedAt), profile.lang)} · ${t('careEvidenceCount', evidenceProgress(incident))}`}
              onPress={() => router.push({ pathname: '/care/plan/[id]', params: { id: incident.id } })}
            />
          ))}
        </View>

        <ThemedText variant="footnote" tone="muted" style={styles.center}>
          {t('careDisclaimer')}
        </ThemedText>
      </ScrollView>
    </View>
  );
}

function LinkCard({ icon, title, hint, onPress }: { icon: IconName; title: string; hint: string; onPress: () => void }) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={[styles.card, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <Icon name={icon} size={26} color={palette.accent} />
      <View style={styles.flex}>
        <ThemedText variant="headline" numberOfLines={1}>
          {title}
        </ThemedText>
        <ThemedText variant="footnote" tone="muted">
          {hint}
        </ThemedText>
      </View>
      <Icon name="forward" size={18} color={palette.muted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  center: { textAlign: 'center', paddingHorizontal: spacing.md },
  section: { gap: spacing.sm },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  bannerText: { flex: 1, gap: spacing.xs },
  shield: { width: 118, height: 118 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
