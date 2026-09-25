import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AllergenWarning } from '@/components/allergen-warning';
import { FitReasonList } from '@/components/fit-banner';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { useT } from '@/i18n';
import type { Fit } from '@/lib/fit';
import type { ProductCard } from '@/lib/types';
import { spacing } from '@/theme';

/**
 * Вкладка «Для меня»: сначала аллергии (они важнее общей оценки), затем остальные причины.
 * Если профиль пуст, объясняем, что настроить, — иначе вкладка выглядит сломанной.
 */
export function ForMeTab({ card, fit }: { card: ProductCard; fit: Fit }) {
  const t = useT();
  const configured = fit.personalized;
  // Аллергены уже в фиолетовом предупреждении сверху — второй раз в списке это шум.
  const others = fit.reasons.filter((r) => r.source !== 'allergen' && r.source !== 'trace');

  return (
    <View style={styles.stack}>
      <AllergenWarning allergens={card.allergens} />

      {others.length ? (
        <Card>
          <SectionTitle>{t('whyAttention')}</SectionTitle>
          <FitReasonList reasons={others} />
        </Card>
      ) : null}

      {!configured ? (
        <Card>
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
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
});
