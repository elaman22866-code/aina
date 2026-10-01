import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { NovaBadge, NutriScoreBadge } from '@/components/pill';
import { SectionRow } from '@/components/section-row';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { HIGH_PER_100G } from '@/lib/fit';
import { formatNumber } from '@/lib/format';
import { estimateNova } from '@/lib/nova';
import type { Nutriments, ProductCard } from '@/lib/types';
import { RISK_COLORS, spacing } from '@/theme';

/** Без этих значений Nutri-Score не посчитать; клетчатка и доля фруктов необязательны. */
const NUTRISCORE_NEEDS: { key: keyof Nutriments; label: keyof Messages }[] = [
  { key: 'energyKcal', label: 'nutrientNameEnergy' },
  { key: 'sugars', label: 'nutrientNameSugars' },
  { key: 'saturatedFat', label: 'nutrientNameSaturatedFat' },
  { key: 'salt', label: 'nutrientNameSalt' },
  { key: 'proteins', label: 'nutrientNameProteins' },
];

/** Сколько признаков переработки называть: дальше список только мешает читать. */
const SHOWN_SIGNS = 4;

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

/**
 * Вкладка «Здоровье»: Nutri-Score, степень переработки и таблица на 100 г.
 * Готовая NOVA от Open Food Facts есть у четверти товаров каталога; у остальных группу оцениваем
 * по составу (src/lib/nova.ts) и прямо пишем, что это оценка и по каким признакам.
 */
export function HealthTab({ card }: { card: ProductCard }) {
  const t = useT();
  const { profile } = useProfile();
  const facts = card.facts;
  const nutriments = facts?.nutriments ?? null;
  const filled = nutriments ? ROWS.filter((row) => nutriments[row.key] != null) : [];
  const estimate = useMemo(
    () => (facts?.novaGroup ? null : estimateNova(card.ingredients, card.classification.coverage)),
    [facts?.novaGroup, card.ingredients, card.classification.coverage],
  );
  const novaGroup = facts?.novaGroup ?? estimate?.group ?? null;
  const missingForScore = NUTRISCORE_NEEDS.filter((need) => nutriments?.[need.key] == null);
  const signs = estimate?.markers.slice(0, SHOWN_SIGNS).join(', ');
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
          // Nutri-Score есть у малой части товаров: магазины публикуют только КБЖУ, а без сахара,
          // насыщенных жиров и соли честно его не посчитать. Говорим, чего именно не хватает.
          <View style={styles.note}>
            <ThemedText tone="muted">{t('nutriscoreMissing')}</ThemedText>
            {missingForScore.length ? (
              <ThemedText variant="footnote" tone="muted">
                {missingForScore.length === NUTRISCORE_NEEDS.length
                  ? t('nutriscoreNeedAll')
                  : t('nutriscoreNeed', { fields: missingForScore.map((need) => t(need.label)).join(', ') })}
              </ThemedText>
            ) : null}
          </View>
        )}
      </Card>

      <Card>
        <SectionTitle>{t('novaTitle')}</SectionTitle>
        {novaGroup ? (
          <View style={styles.note}>
            <View style={styles.badgeRow}>
              <NovaBadge group={novaGroup} />
              <ThemedText variant="callout" style={styles.badgeText}>
                {t(`nova${novaGroup}` as 'nova1')}
              </ThemedText>
            </View>
            {estimate ? (
              <ThemedText variant="footnote" tone="muted">
                {t('novaEstimated')}
                {signs
                  ? `. ${t(estimate.group === 4 ? 'novaSignsUltra' : 'novaSignsProcessed', { markers: signs })}`
                  : ''}
              </ThemedText>
            ) : null}
          </View>
        ) : (
          <View style={styles.note}>
            <ThemedText tone="muted">{t('novaMissing')}</ThemedText>
            <ThemedText variant="footnote" tone="muted">
              {t('novaMissingReason')}
            </ThemedText>
          </View>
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
  note: { gap: spacing.sm },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badgeText: { flex: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
