import { StyleSheet, View } from 'react-native';

import { IngredientList } from '@/components/ingredient-list';
import { ScoreBadge } from '@/components/score-badge';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import type { Analysis, Ingredient } from '@/lib/types';
import { spacing } from '@/theme';

/** Вкладка «Состав»: оценка состава, разобранный список и аллергены из разметки. */
export function CompositionView({
  analysis,
  onSelect,
}: {
  analysis: Analysis;
  onSelect?: (item: Ingredient) => void;
}) {
  const t = useT();
  const { classification: c, allergens } = analysis;
  const names = (codes: string[]) => codes.map((code) => t(`allergen_${code}` as 'allergen_milk')).join(', ');

  return (
    <View style={styles.stack}>
      <Card>
        <ScoreBadge score={c.score} risk={c.overall} coverage={c.coverage} />
      </Card>

      <Card>
        <SectionTitle>{t('ingredients')}</SectionTitle>
        {analysis.ingredients.length ? (
          <IngredientList items={analysis.ingredients} onSelect={onSelect} />
        ) : (
          <ThemedText tone="muted">{t('noIngredients')}</ThemedText>
        )}
      </Card>

      {allergens.contains.length || allergens.may_contain.length ? (
        <Card>
          {allergens.contains.length ? (
            <>
              <SectionTitle>{t('allergensTitle')}</SectionTitle>
              <ThemedText>{names(allergens.contains)}</ThemedText>
            </>
          ) : null}
          {allergens.may_contain.length ? (
            <>
              <SectionTitle>{t('mayContainTitle')}</SectionTitle>
              <ThemedText>{names(allergens.may_contain)}</ThemedText>
            </>
          ) : null}
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
});
