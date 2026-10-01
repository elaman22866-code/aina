import { StyleSheet, View } from 'react-native';

import { IngredientList, RiskLegend } from '@/components/ingredient-list';
import { ScoreBadge } from '@/components/score-badge';
import { ThemedText } from '@/components/themed-text';
import { Card, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import type { Analysis, Ingredient } from '@/lib/types';
import { spacing } from '@/theme';

/**
 * Вкладка «Состав»: разобранный список с легендой цветов и аллергены из разметки.
 *
 * В карточке товара оценку уже показывает плашка над вкладками, поэтому здесь её не повторяем
 * (`showScore={false}`) — сверху остаются полнота разбора и легенда. Предпросмотр
 * сфотографированного состава плашки не имеет, там оценка нужна (по умолчанию).
 */
export function CompositionView({
  analysis,
  onSelect,
  showScore = true,
}: {
  analysis: Analysis;
  onSelect?: (item: Ingredient) => void;
  showScore?: boolean;
}) {
  const t = useT();
  const { classification: c, allergens } = analysis;
  const names = (codes: string[]) => codes.map((code) => t(`allergen_${code}` as 'allergen_milk')).join(', ');

  return (
    <View style={styles.stack}>
      {showScore ? (
        <Card>
          <ScoreBadge score={c.score} risk={c.overall} coverage={c.coverage} />
        </Card>
      ) : null}

      <Card>
        {showScore ? (
          <SectionTitle>{t('ingredients')}</SectionTitle>
        ) : analysis.ingredients.length ? (
          <ThemedText variant="subhead" tone="muted">
            {t('coverage', { percent: Math.round(c.coverage * 100) })}
          </ThemedText>
        ) : null}
        {analysis.ingredients.length ? (
          <>
            <RiskLegend items={analysis.ingredients} />
            <IngredientList items={analysis.ingredients} onSelect={onSelect} />
          </>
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
