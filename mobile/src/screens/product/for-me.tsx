import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AllergenWarning } from '@/components/allergen-warning';
import { FitReasonList } from '@/components/fit-banner';
import { RiskDot } from '@/components/score-badge';
import { Stagger } from '@/components/stagger';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { type Messages, useT } from '@/i18n';
import type { Fit } from '@/lib/fit';
import { flaggedIngredients, ingredientTitle } from '@/lib/ingredient-summary';
import type { Ingredient, ProductCard } from '@/lib/types';
import { spacing, TOUCH_TARGET, usePalette } from '@/theme';

/** Сколько веществ назвать на первой вкладке: остальное — во вкладке «Состав». */
const SHOWN_FLAGGED = 5;

const ITEM_RISK_KEY: Record<'red' | 'yellow', keyof Messages> = { red: 'itemRiskRed', yellow: 'itemRiskYellow' };

/**
 * Вкладка «Для меня»: сначала аллергии (они важнее общей оценки), затем личные причины,
 * затем — что именно в составе вредное или спорное. Общая фраза «есть ингредиенты
 * с замечаниями» ничего не объясняет, поэтому вместо неё называем сами вещества.
 * Если профиль пуст, объясняем, что настроить, — иначе вкладка выглядит сломанной.
 */
export function ForMeTab({
  card,
  fit,
  onSelect,
  onShowAll,
}: {
  card: ProductCard;
  fit: Fit;
  onSelect: (item: Ingredient) => void;
  onShowAll: () => void;
}) {
  const t = useT();
  const configured = fit.personalized;
  const flagged = flaggedIngredients(card.ingredients);
  // Аллергены уже в фиолетовом предупреждении сверху — второй раз в списке это шум.
  // Общую причину «красный состав» заменяет список самих веществ ниже.
  const others = fit.reasons.filter(
    (r) => r.source !== 'allergen' && r.source !== 'trace' && !(r.source === 'composition' && flagged.length),
  );

  return (
    <View style={styles.stack}>
      {/* Аллергия — вне лесенки: предупреждение должно стоять на месте сразу, без задержки. */}
      <AllergenWarning allergens={card.allergens} />

      <Stagger>
        {others.length ? (
          <Card>
            <SectionTitle icon="person-circle-outline" tint="pink">
              {t('whyAttention')}
            </SectionTitle>
            <FitReasonList reasons={others} />
          </Card>
        ) : null}

        {flagged.length ? (
          <Card>
            <SectionTitle icon="flask-outline" tint="violet">
              {t('flaggedTitle')}
            </SectionTitle>
            <View>
              {flagged.slice(0, SHOWN_FLAGGED).map((item, index) => (
                <FlaggedRow
                  key={`${item.match?.kind}-${item.match?.key}`}
                  item={item}
                  last={index === Math.min(flagged.length, SHOWN_FLAGGED) - 1}
                  onPress={() => onSelect(item)}
                />
              ))}
            </View>
            <Button title={t('flaggedAll')} variant="secondary" size="sm" onPress={onShowAll} />
          </Card>
        ) : null}

        {!configured ? (
          <Card>
            <SectionTitle icon="options-outline" tint="teal">
              {t('forMeSetupTitle')}
            </SectionTitle>
            <ThemedText tone="muted">{t('forMeSetupHint')}</ThemedText>
            <Button
              title={t('forMeSetupAction')}
              variant="secondary"
              size="sm"
              onPress={() => router.push('/(tabs)/profile')}
            />
          </Card>
        ) : null}

        {configured && !fit.reasons.length && fit.basis === 'full' ? (
          <Card>
            <ThemedText tone="muted">{t('fitOkHint')}</ThemedText>
          </Card>
        ) : null}
      </Stagger>
    </View>
  );
}

function FlaggedRow({ item, last, onPress }: { item: Ingredient; last: boolean; onPress: () => void }) {
  const t = useT();
  const palette = usePalette();
  const risk = item.risk === 'red' ? 'red' : 'yellow';
  const title = ingredientTitle(item);
  const label = t(ITEM_RISK_KEY[risk]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${label}`}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth },
        pressed && { backgroundColor: palette.surfaceAlt },
      ]}
    >
      <RiskDot risk={risk} />
      <View style={styles.rowText}>
        <ThemedText variant="callout">{title}</ThemedText>
        <ThemedText variant="footnote" tone="muted">
          {label}
        </ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET + spacing.sm,
    paddingVertical: spacing.sm,
  },
  rowText: { flex: 1, gap: 2 },
});
