import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, type ScrollViewInstance, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { EmergencySigns } from '@/components/care';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { type IconName, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { evidenceProgress, type Incident, incidentTitle } from '@/lib/care/incident';
import { loadIncidents, startIncident } from '@/lib/care/store';
import { formatDay } from '@/lib/format';
import { radius, shadows, spacing, usePalette } from '@/theme';

/**
 * AINA Care — помощь при подозрении на пищевое отравление: оценка состояния, запись происшествия
 * с доказательствами, план действий и документы. Экстренные номера видны сразу, без прокрутки
 * вглубь: если человеку плохо, ему не нужно проходить анкету, чтобы позвонить.
 */
export function CareHubScreen({ scrollToIncidents }: { scrollToIncidents?: boolean }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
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

  return (
    <ScrollView
      ref={setScroller}
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      onContentSizeChange={() => {
        if (scrollToIncidents && incidentsY > 0) scroller?.scrollTo({ y: incidentsY, animated: false });
      }}
    >
      <View style={[styles.hero, { backgroundColor: palette.accentSoft }]}>
        <View style={[styles.heroIcon, { backgroundColor: palette.surface }]}>
          <Icon name="medkit" size={28} color={palette.accent} />
        </View>
        <View style={styles.flex}>
          <ThemedText variant="title3" color={palette.accentInk}>
            {t('careHeroTitle')}
          </ThemedText>
          <ThemedText variant="subhead" color={palette.accentInk}>
            {t('careHeroText')}
          </ThemedText>
        </View>
      </View>

      <ActionCard icon="pulse" title={t('careCheck')} hint={t('careCheckHint')} onPress={() => router.push('/care/check')} />
      <ActionCard icon="document-text" title={t('careNewIncident')} hint={t('careNewIncidentHint')} onPress={startNew} />

      <EmergencySigns />

      <View onLayout={(event) => setIncidentsY(event.nativeEvent.layout.y)} style={styles.section}>
        <SectionTitle icon="folder-open-outline" tint="blue">
          {t('careIncidents')}
        </SectionTitle>
        {incidents && incidents.length === 0 ? (
          <ThemedText variant="subhead" tone="muted">
            {t('careIncidentsEmpty')}
          </ThemedText>
        ) : null}
        {(incidents ?? []).map((incident) => {
          const progress = evidenceProgress(incident);
          return (
            <PressableScale
              key={incident.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/care/plan/[id]', params: { id: incident.id } })}
              style={[styles.incident, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
            >
              <View style={[styles.incidentIcon, { backgroundColor: palette.beige }]}>
                <Icon name="document-text-outline" size={22} color={palette.attentionInk} />
              </View>
              <View style={styles.flex}>
                <ThemedText variant="headline" numberOfLines={1}>
                  {incidentTitle(incident, t('careUntitled'))}
                </ThemedText>
                <ThemedText variant="footnote" tone="muted">
                  {formatDay(new Date(incident.updatedAt), profile.lang)} · {t('careEvidenceCount', progress)}
                </ThemedText>
              </View>
              <Icon name="chevron-forward" size={18} color={palette.muted} />
            </PressableScale>
          );
        })}
      </View>

      <ThemedText variant="footnote" tone="muted" style={styles.center}>
        {t('careDisclaimer')}
      </ThemedText>
    </ScrollView>
  );
}

function ActionCard({ icon, title, hint, onPress }: { icon: IconName; title: string; hint: string; onPress: () => void }) {
  const palette = usePalette();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={[styles.action, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <View style={[styles.actionIcon, { backgroundColor: palette.accentSoft }]}>
        <Icon name={icon} size={24} color={palette.accent} />
      </View>
      <View style={styles.flex}>
        <ThemedText variant="headline">{title}</ThemedText>
        <ThemedText variant="footnote" tone="muted">
          {hint}
        </ThemedText>
      </View>
      <Icon name="chevron-forward" size={20} color={palette.muted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  center: { textAlign: 'center', paddingHorizontal: spacing.md },
  hero: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', padding: spacing.lg, borderRadius: radius.lg },
  heroIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  incident: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  incidentIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
