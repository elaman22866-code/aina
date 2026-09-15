import { StyleSheet, Text, View } from 'react-native';

import { AllergenWarning } from '@/components/allergen-warning';
import { IngredientList } from '@/components/ingredient-list';
import { ScoreBadge } from '@/components/score-badge';
import { Card, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import type { Analysis } from '@/lib/types';
import { spacing, usePalette } from '@/theme';

/** Общий блок карточки: оценка, личные предупреждения, пояснения, состав, аллергены. */
export function AnalysisView({ analysis }: { analysis: Analysis }) {
  const t = useT();
  const palette = usePalette();
  const { classification: c, allergens } = analysis;
  const attention = c.highlights.filter((h) => h.explanation);

  const allergenNames = (codes: string[]) => codes.map((code) => t(`allergen_${code}` as 'allergen_milk')).join(', ');

  return (
    <View style={styles.stack}>
      <AllergenWarning allergens={allergens} />

      <Card>
        <ScoreBadge score={c.score} risk={c.overall} coverage={c.coverage} />
      </Card>

      {attention.length ? (
        <Card>
          <SectionTitle>{t('whyAttention')}</SectionTitle>
          {attention.map((h) => (
            <View key={`${h.kind}-${h.id}`} style={styles.highlight}>
              <Text style={[styles.highlightTitle, { color: palette.text }]}>
                {h.risk === 'red' ? '🔴' : '🟡'} {h.kind === 'additive' ? `${h.key} · ` : ''}
                {h.name}
              </Text>
              <Text style={[styles.highlightText, { color: palette.muted }]}>{h.explanation}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card>
        <SectionTitle>{t('ingredients')}</SectionTitle>
        {analysis.ingredients.length ? (
          <IngredientList items={analysis.ingredients} />
        ) : (
          <Text style={{ color: palette.muted }}>{t('noIngredients')}</Text>
        )}
      </Card>

      {allergens.contains.length || allergens.may_contain.length ? (
        <Card>
          {allergens.contains.length ? (
            <>
              <SectionTitle>{t('allergensTitle')}</SectionTitle>
              <Text style={{ color: palette.text }}>{allergenNames(allergens.contains)}</Text>
            </>
          ) : null}
          {allergens.may_contain.length ? (
            <>
              <SectionTitle>{t('mayContainTitle')}</SectionTitle>
              <Text style={{ color: palette.text }}>{allergenNames(allergens.may_contain)}</Text>
            </>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  highlight: { gap: 2 },
  highlightTitle: { fontSize: 16, fontWeight: '600' },
  highlightText: { fontSize: 14, lineHeight: 20 },
});
