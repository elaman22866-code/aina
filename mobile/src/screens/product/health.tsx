import { StyleSheet, View } from 'react-native';

import { NovaBadge, NutriScoreBadge } from '@/components/pill';
import { SectionRow } from '@/components/section-row';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { HIGH_PER_100G } from '@/lib/fit';
import { formatNumber } from '@/lib/format';
import type { CatalogFacts, Nutriments } from '@/lib/types';
import { RISK_COLORS, spacing } from '@/theme';

// Порядок как на упаковке: калорийность, жиры, углеводы, белки, соль.
const ROWS: { key: keyof Nutriments; label: keyof Messages; unit: 'kcal' | 'g'; indent?: boolean }[] = [
  { key: 'energyKcal', label: 'nutrientEnergy', unit: 'kcal' },
  { key: 'fat', label: 'nutrientFat', unit: 'g' },
  { key: 'saturatedFat', label: 'nutrientSaturatedFat', unit: 'g', indent: true },
  { key: 'carbohydrates', label: 'nutrientCarbohydrates', unit: 'g' },
  { key: 'sugars', label: 'nutrientSugars', unit: 'g', indent: true },
  { key: 'fiber', label: 'nutrientFiber', unit: 'g' },
  { key: 'proteins', label: 'nutrientProteins', unit: 'g' },
  { key: 'salt', label: 'nutrientSalt', unit: 'g' },
];

/** Вкладка «Здоровье»: Nutri-Score, степень переработки и таблица на 100 г. */
export function HealthTab({ facts }: { facts?: CatalogFacts }) {
  const t = useT();
  const { profile } = useProfile();
  const nutriments = facts?.nutriments ?? null;
  const filled = nutriments ? ROWS.filter((row) => nutriments[row.key] != null) : [];
  // Единицы измерения тоже переводятся: в казахском это «ккал» и «г» кириллицей, в английском — kcal и g.
  const value = (amount: number | null, unit: 'kcal' | 'g') =>
    amount == null
      ? '—'
      : `${formatNumber(amount, profile.lang)} ${t(unit === 'kcal' ? 'unitKcal' : 'unitGram')}`;

  return (
    <View style={styles.stack}>
      <Card>
        <SectionTitle>{t('nutriscoreTitle')}</SectionTitle>
        {facts?.nutriscore ? (
          <View style={styles.badgeRow}>
            <NutriScoreBadge grade={facts.nutriscore} />
            <ThemedText variant="footnote" tone="muted" style={styles.badgeText}>
              {t('nutriscoreHint')}
            </ThemedText>
          </View>
        ) : (
          // Nutri-Score есть у малой части товаров — говорим об этом прямо, а не рисуем пустую плашку.
          <ThemedText tone="muted">{t('nutriscoreMissing')}</ThemedText>
        )}
      </Card>

      <Card>
        <SectionTitle>{t('novaTitle')}</SectionTitle>
        {facts?.novaGroup ? (
          <View style={styles.badgeRow}>
            <NovaBadge group={facts.novaGroup} />
            <ThemedText variant="callout" style={styles.badgeText}>
              {t(`nova${facts.novaGroup}` as 'nova1')}
            </ThemedText>
          </View>
        ) : (
          <ThemedText tone="muted">{t('novaMissing')}</ThemedText>
        )}
      </Card>

      <Card>
        <SectionTitle>{`${t('nutritionTitle')} · ${t('per100g')}`}</SectionTitle>
        {filled.length && nutriments ? (
          filled.map((row, index) => (
            <SectionRow
              key={row.key}
              title={row.indent ? `   ${t(row.label)}` : t(row.label)}
              value={value(nutriments[row.key], row.unit)}
              subtitle={high(row.key, nutriments[row.key]) ? t('nutrientHigh') : undefined}
              left={high(row.key, nutriments[row.key]) ? <Dot /> : undefined}
              last={index === filled.length - 1}
            />
          ))
        ) : (
          <ThemedText tone="muted">{t('nutritionMissing')}</ThemedText>
        )}
      </Card>
    </View>
  );
}

const Dot = () => <View style={[styles.dot, { backgroundColor: RISK_COLORS.red.fill }]} />;

/** «Много» по светофорной шкале FSA — та же, по которой считают high на упаковках. */
function high(key: keyof Nutriments, amount: number | null): boolean {
  if (amount == null) return false;
  if (key === 'sugars') return amount > HIGH_PER_100G.sugars;
  if (key === 'salt') return amount > HIGH_PER_100G.salt;
  if (key === 'saturatedFat') return amount > HIGH_PER_100G.saturatedFat;
  if (key === 'fat') return amount > HIGH_PER_100G.fat;
  return false;
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badgeText: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
