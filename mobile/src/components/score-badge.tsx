import { StyleSheet, Text, View } from 'react-native';

import type { Risk } from '@/constants';
import { useT } from '@/i18n';
import { RISK_COLORS, spacing, usePalette } from '@/theme';

const LABEL_KEYS = {
  green: 'riskGreen',
  yellow: 'riskYellow',
  red: 'riskRed',
  unknown: 'riskUnknown',
} as const;

export function riskLabelKey(risk: Risk) {
  return LABEL_KEYS[risk];
}

/** Итог продукта: цветной круг со скором и словесная подпись — цвет никогда не единственный сигнал. */
export function ScoreBadge({ score, risk, coverage }: { score: number | null; risk: Risk; coverage: number }) {
  const t = useT();
  const palette = usePalette();
  const colors = RISK_COLORS[risk];

  return (
    <View style={styles.row} accessibilityRole="summary" accessibilityLabel={`${t(LABEL_KEYS[risk])}, ${score ?? ''}`}>
      <View style={[styles.circle, { backgroundColor: colors.fill }]}>
        <Text style={[styles.score, { color: colors.onFill }]}>{score ?? '?'}</Text>
      </View>
      <View style={styles.texts}>
        <Text style={[styles.label, { color: palette.text }]}>{t(LABEL_KEYS[risk])}</Text>
        <Text style={[styles.coverage, { color: palette.muted }]}>
          {t('coverage', { percent: Math.round(coverage * 100) })}
        </Text>
      </View>
    </View>
  );
}

export function RiskDot({ risk, size = 12 }: { risk: Risk; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: RISK_COLORS[risk].fill,
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  circle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  score: { fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  texts: { flex: 1, gap: 2 },
  label: { fontSize: 20, fontWeight: '600' },
  coverage: { fontSize: 14 },
});
