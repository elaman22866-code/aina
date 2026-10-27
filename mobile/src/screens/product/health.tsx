import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Donut } from '@/components/donut';
import { GradeScale, type ScaleStep } from '@/components/grade-scale';
import { NutrientBar } from '@/components/nutrient-bar';
import { Stagger } from '@/components/stagger';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { estimateNova } from '@/lib/nova';
import { type EnergyPart, energySplit, intakeShare, type Macro, type NutrientLevel, nutrientLevel } from '@/lib/nutrition';
import type { Nutriments, ProductCard } from '@/lib/types';
import { fontFor, NOVA_COLORS, NUTRISCORE_COLORS, RISK_COLORS, spacing, useMacroColors, usePalette } from '@/theme';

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

const NUTRISCORE_STEPS: ScaleStep[] = ['a', 'b', 'c', 'd', 'e'].map((key) => ({
  key,
  label: key.toUpperCase(),
  ...NUTRISCORE_COLORS[key],
}));

const NOVA_STEPS: ScaleStep[] = [1, 2, 3, 4].map((group) => ({ key: String(group), label: String(group), ...NOVA_COLORS[group] }));

/** Уровень FSA — светофор: зелёный «мало», жёлтый «средне», красный «много». Рядом всегда слово. */
const LEVEL_COLOR: Record<NutrientLevel, string> = {
  low: RISK_COLORS.green.fill,
  medium: RISK_COLORS.yellow.fill,
  high: RISK_COLORS.red.fill,
};

const LEVEL_TEXT: Record<NutrientLevel, keyof Messages> = {
  low: 'nutrientLow',
  medium: 'nutrientMedium',
  high: 'nutrientHigh',
};

/**
 * Вкладка «Здоровье»: Nutri-Score, степень переработки и таблица на 100 г.
 * Готовая NOVA от Open Food Facts есть у четверти товаров каталога; у остальных группу оцениваем
 * по составу (src/lib/nova.ts) и прямо пишем, что это оценка и по каким признакам.
 *
 * Nutri-Score и NOVA — шкалами: видно не только оценку, но и сколько ступеней лучше и хуже.
 * Пищевая ценность — полосами доли дневной нормы с уровнем FSA «мало / средне / много».
 */
export function HealthTab({ card }: { card: ProductCard }) {
  const t = useT();
  const facts = card.facts;
  const nutriments = facts?.nutriments ?? null;
  const filled = nutriments ? ROWS.filter((row) => nutriments[row.key] != null) : [];
  const estimate = useMemo(
    () => (facts?.novaGroup ? null : estimateNova(card.ingredients, card.classification.coverage)),
    [facts?.novaGroup, card.ingredients, card.classification.coverage],
  );
  const novaGroup = facts?.novaGroup ?? estimate?.group ?? null;
  const grade = facts?.nutriscore?.trim().toLowerCase() || null;
  const knownGrade = grade && NUTRISCORE_COLORS[grade] ? grade : null;
  const missingForScore = NUTRISCORE_NEEDS.filter((need) => nutriments?.[need.key] == null);
  const signs = estimate?.markers.slice(0, SHOWN_SIGNS).join(', ');
  const split = nutriments ? energySplit(nutriments) : null;

  return (
    <Stagger>
      <Card>
        <SectionTitle icon="nutrition-outline" tint="teal">
          {t('nutriscoreTitle')}
        </SectionTitle>
        <GradeScale
          steps={NUTRISCORE_STEPS}
          active={knownGrade}
          label={knownGrade ? t('nutriscoreLabel', { grade: knownGrade.toUpperCase() }) : t('nutriscoreMissing')}
        />
        {knownGrade ? (
          <ThemedText variant="footnote" tone="muted">
            {t('nutriscoreHint')}
          </ThemedText>
        ) : (
          // Nutri-Score есть у малой части товаров: магазины публикуют только КБЖУ, а без сахара,
          // насыщенных жиров и соли честно его не посчитать. Говорим, чего именно не хватает.
          <View style={styles.note}>
            <ThemedText variant="headline">{t('nutriscoreMissing')}</ThemedText>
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
        <SectionTitle icon="flask-outline" tint="violet">
          {t('novaTitle')}
        </SectionTitle>
        <GradeScale
          steps={NOVA_STEPS}
          active={novaGroup ? String(novaGroup) : null}
          label={novaGroup ? t('novaLabel', { group: novaGroup }) : t('novaMissing')}
        />
        {novaGroup ? (
          <View style={styles.note}>
            <ThemedText variant="headline">{t(`nova${novaGroup}` as 'nova1')}</ThemedText>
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
            <ThemedText variant="headline">{t('novaMissing')}</ThemedText>
            <ThemedText variant="footnote" tone="muted">
              {t('novaMissingReason')}
            </ThemedText>
          </View>
        )}
      </Card>

      {split ? <EnergySplitCard parts={split} energy={nutriments?.energyKcal ?? null} /> : null}

      <Card>
        <SectionTitle icon="bar-chart-outline" tint="blue">
          {`${t('nutritionTitle')} · ${t('per100g')}`}
        </SectionTitle>
        {filled.length && nutriments ? (
          <>
            {filled.map((row) => (
              <NutrientRow key={row.key} row={row} amount={nutriments[row.key]} />
            ))}
            <ThemedText variant="caption" tone="muted">
              {t('nutritionFootnote')}
            </ThemedText>
          </>
        ) : (
          <ThemedText tone="muted">{t('nutritionMissing')}</ThemedText>
        )}
      </Card>
    </Stagger>
  );
}

const MACRO_LABEL: Record<Macro, keyof Messages> = {
  proteins: 'nutrientProteins',
  fat: 'nutrientFat',
  carbohydrates: 'nutrientCarbohydrates',
};

/**
 * «Откуда калории» — пончик долей энергии белков, жиров и углеводов, в центре калорийность на 100 г,
 * справа легенда: вещество, проценты и граммы. Как «Nutrition Breakdown» в образце. Цвета веществ —
 * те же, что у меток плиток БЖУ под названием товара.
 */
function EnergySplitCard({ parts, energy }: { parts: EnergyPart[]; energy: number | null }) {
  const t = useT();
  const macro = useMacroColors();
  const { profile } = useProfile();
  const total = energy ?? parts.reduce((sum, part) => sum + part.kcal, 0);
  const describe = parts.map((part) => `${t(MACRO_LABEL[part.key])} ${t('energyPercent', { percent: part.percent })}`).join(', ');

  return (
    <Card>
      <SectionTitle icon="pie-chart-outline" tint="pink">
        {t('energySplitTitle')}
      </SectionTitle>
      <View style={styles.split}>
        <Donut segments={parts.map((part) => ({ key: part.key, value: part.kcal, color: macro[part.key] }))} label={describe}>
          <ThemedText variant="title2" style={styles.value} maxFontSizeMultiplier={1.2}>
            {formatNumber(Math.round(total), profile.lang)}
          </ThemedText>
          <ThemedText variant="caption" tone="muted" maxFontSizeMultiplier={1.2}>
            {t('unitKcal')}
          </ThemedText>
        </Donut>
        <View style={styles.legend}>
          {parts.map((part) => (
            <View key={part.key} style={styles.legendRow} accessible accessibilityLabel={`${t(MACRO_LABEL[part.key])}: ${t('energyPercent', { percent: part.percent })}`}>
              <View style={[styles.legendDot, { backgroundColor: macro[part.key] }]} />
              <View style={styles.flex}>
                <ThemedText variant="callout">{t(MACRO_LABEL[part.key])}</ThemedText>
                <ThemedText variant="footnote" tone="muted">
                  {`${formatNumber(part.grams, profile.lang)} ${t('unitGram')}`}
                </ThemedText>
              </View>
              <ThemedText variant="headline" style={styles.value}>
                {t('energyPercent', { percent: part.percent })}
              </ThemedText>
            </View>
          ))}
        </View>
      </View>
      <ThemedText variant="caption" tone="muted">
        {t('energySplitHint')}
      </ThemedText>
    </Card>
  );
}

/**
 * Строка пищевой ценности: название и количество, под ними полоса доли дневной нормы, ниже —
 * уровень FSA словом и процент нормы. Цвет полосы — уровень (зелёный / жёлтый / красный), а там,
 * где уровня у вещества нет (калории, углеводы, белки), — нейтральный фирменный.
 */
function NutrientRow({ row, amount }: { row: (typeof ROWS)[number]; amount: number | null }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const level = nutrientLevel(row.key, amount);
  const share = intakeShare(row.key, amount);
  // Единицы измерения тоже переводятся: в казахском это «ккал» и «г» кириллицей, в английском — kcal и g.
  const value =
    amount == null ? '—' : `${formatNumber(amount, profile.lang)} ${t(row.unit === 'kcal' ? 'unitKcal' : 'unitGram')}`;
  const percent = share == null ? null : t('nutrientShare', { percent: Math.round(share * 100) });

  return (
    <View
      style={[styles.row, row.indent && styles.indent]}
      accessible
      accessibilityLabel={[t(row.label), value, level ? t(LEVEL_TEXT[level]) : null, percent].filter(Boolean).join(', ')}
    >
      <View style={styles.rowHead}>
        <ThemedText variant={row.indent ? 'subhead' : 'callout'} tone={row.indent ? 'muted' : 'default'} style={styles.flex}>
          {t(row.label)}
        </ThemedText>
        <ThemedText variant="callout" style={styles.value}>
          {value}
        </ThemedText>
      </View>
      {share != null && amount != null ? <NutrientBar share={share} color={level ? LEVEL_COLOR[level] : palette.accent} /> : null}
      {level || percent ? (
        <View style={styles.rowFoot}>
          {level ? (
            <View style={styles.level}>
              <View style={[styles.dot, { backgroundColor: LEVEL_COLOR[level] }]} />
              <ThemedText variant="footnote" style={styles.levelText}>
                {t(LEVEL_TEXT[level])}
              </ThemedText>
            </View>
          ) : null}
          {percent ? (
            <ThemedText variant="footnote" tone="muted">
              {percent}
            </ThemedText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  split: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  legend: { flex: 1, gap: spacing.md },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  legendDot: { width: 12, height: 12, borderRadius: 6 },
  note: { gap: spacing.xs },
  row: { gap: spacing.xs + 2, paddingVertical: spacing.xs },
  indent: { paddingLeft: spacing.lg },
  rowHead: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  flex: { flex: 1 },
  value: { fontVariant: ['tabular-nums'], ...fontFor('600') },
  rowFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  level: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  levelText: { ...fontFor('600') },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
