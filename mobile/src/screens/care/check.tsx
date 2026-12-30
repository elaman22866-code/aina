import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { EmergencyCallBar } from '@/components/care';
import { Chips } from '@/components/chips';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, type IconName, Segmented, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import { startIncident } from '@/lib/care/store';
import {
  COMMON_SYMPTOMS,
  DEHYDRATION_SIGNS,
  EMPTY_ANSWERS,
  type Fever,
  type HubSymptom,
  RED_FLAGS,
  RISK_GROUPS,
  type SymptomAnswers,
  triage,
  type TriageLevel,
} from '@/lib/care/triage';
import { radius, spacing, usePalette } from '@/theme';

function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

/**
 * Оценка состояния: отмеченные симптомы → уровень срочности (lib/care/triage.ts). Итог стоит сверху
 * и меняется сразу: человек видит «нужна срочная помощь» в тот момент, когда отметил тревожный
 * признак, а не после последнего вопроса. Это не диагноз — экран так и пишет.
 */
export function CareCheckScreen({ marked = [] }: { marked?: HubSymptom[] }) {
  const t = useT();
  const palette = usePalette();
  const [answers, setAnswers] = useState<SymptomAnswers>(() => ({
    ...EMPTY_ANSWERS,
    // Отмеченное на первом шаге (экран AINA Care) переносится сюда; температуру человек уточняет ниже.
    common: COMMON_SYMPTOMS.filter((code) => marked.includes(code)),
    fever: marked.includes('fever') ? 'low' : EMPTY_ANSWERS.fever,
    dehydration: marked.includes('dehydration') ? ['suspected'] : [],
  }));
  const result = triage(answers);
  const set = (patch: Partial<SymptomAnswers>) => setAnswers((prev) => ({ ...prev, ...patch }));

  const look: Record<TriageLevel, { bg: string; ink: string; icon: IconName; title: string; text: string }> = {
    none: { bg: palette.surfaceAlt, ink: palette.muted, icon: 'help-circle', title: t('careLevelNone'), text: t('careLevelNoneText') },
    mild: { bg: palette.accentSoft, ink: palette.accentInk, icon: 'leaf', title: t('careLevelMild'), text: t('careLevelMildText') },
    doctor: {
      bg: palette.attentionSoft,
      ink: palette.attentionInk,
      icon: 'medical',
      title: t('careLevelDoctor'),
      text: t('careLevelDoctorText', { reasons: result.doctorReasons.map((r) => t(`reason_${r}`)).join(', ') }),
    },
    emergency: {
      bg: palette.dangerSoft,
      ink: palette.dangerInk,
      icon: 'alert-circle',
      title: t('careLevelEmergency'),
      text: t('careLevelEmergencyText', { flags: result.redFlags.map((f) => t(`redflag_${f}`).toLowerCase()).join(', ') }),
    },
  };
  const verdict = look[result.level];

  const record = async () => {
    const listed = [...answers.common.map((s) => t(`symptom_${s}`)), ...answers.redFlags.map((f) => t(`redflag_${f}`))];
    const id = await startIncident({ symptoms: listed.map((s) => s.toLowerCase()).join(', ') });
    router.push({ pathname: '/care/incident/[id]', params: { id } });
  };

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <View style={[styles.verdict, { backgroundColor: verdict.bg }]} accessibilityLiveRegion="polite">
        <View style={styles.verdictHead}>
          <Icon name={verdict.icon} size={26} color={verdict.ink} />
          <View style={styles.flex}>
            <ThemedText variant="footnote" color={verdict.ink}>
              {t('careResult')}
            </ThemedText>
            <ThemedText variant="title3" color={verdict.ink}>
              {verdict.title}
            </ThemedText>
          </View>
        </View>
        <ThemedText variant="subhead" color={verdict.ink}>
          {verdict.text}
        </ThemedText>
        {result.level === 'emergency' || result.level === 'doctor' ? <EmergencyCallBar /> : null}
      </View>

      <Card>
        <SectionTitle icon="alert-circle-outline" tint="pink">
          {t('careRedFlags')}
        </SectionTitle>
        <Chips codes={RED_FLAGS} selected={answers.redFlags} label={(c) => t(`redflag_${c}`)} onToggle={(c) => set({ redFlags: toggle(answers.redFlags, c) })} />
      </Card>

      <Card>
        <SectionTitle icon="body-outline" tint="teal">
          {t('careSymptoms')}
        </SectionTitle>
        <Chips codes={COMMON_SYMPTOMS} selected={answers.common} label={(c) => t(`symptom_${c}`)} onToggle={(c) => set({ common: toggle(answers.common, c) })} />
        <Chips
          codes={['longer'] as const}
          selected={answers.longerThan3Days ? ['longer'] : []}
          label={() => t('careLonger')}
          onToggle={() => set({ longerThan3Days: !answers.longerThan3Days })}
        />
      </Card>

      <Card>
        <SectionTitle icon="thermometer-outline" tint="violet">
          {t('careFever')}
        </SectionTitle>
        <Segmented<Fever>
          value={answers.fever}
          onChange={(fever) => set({ fever })}
          options={[
            { value: 'none', label: t('fever_none') },
            { value: 'low', label: t('fever_low') },
            { value: 'high', label: t('fever_high') },
          ]}
          tone="surface"
        />
      </Card>

      <Card>
        <SectionTitle icon="water-outline" tint="blue">
          {t('careDehydration')}
        </SectionTitle>
        <Chips
          codes={DEHYDRATION_SIGNS}
          selected={answers.dehydration}
          label={(c) => t(`dehydration_${c}`)}
          onToggle={(c) => set({ dehydration: toggle(answers.dehydration, c) })}
        />
      </Card>

      <Card>
        <SectionTitle icon="people-outline" tint="pink">
          {t('careRiskGroups')}
        </SectionTitle>
        <Chips codes={RISK_GROUPS} selected={answers.riskGroups} label={(c) => t(`risk_${c}`)} onToggle={(c) => set({ riskGroups: toggle(answers.riskGroups, c) })} />
      </Card>

      <ThemedText variant="footnote" tone="muted" style={styles.note}>
        {t('careNoDiagnosis')}
      </ThemedText>
      <Button title={t('careNextIncident')} icon="document-text-outline" onPress={record} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  verdict: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  verdictHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  note: { textAlign: 'center', paddingHorizontal: spacing.md },
});
