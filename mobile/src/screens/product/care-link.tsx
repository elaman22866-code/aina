import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import { startIncident } from '@/lib/care/store';
import type { ProductCard } from '@/lib/types';
import { radius, spacing, usePalette } from '@/theme';

/**
 * «Плохо после этого продукта?» — вход в AINA Care прямо с карточки: обращение создаётся
 * с названием, производителем и штрихкодом товара, чтобы человеку не переписывать их с упаковки.
 */
export function CareLink({ card }: { card: ProductCard }) {
  const t = useT();
  const palette = usePalette();
  const open = async () => {
    const id = await startIncident({
      productName: card.name ?? '',
      manufacturer: card.facts?.manufacturer ?? card.brand ?? '',
      barcode: card.barcode ?? '',
    });
    router.push({ pathname: '/care/incident/[id]', params: { id } });
  };
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${t('productCareTitle')}. ${t('productCareHint')}`}
      onPress={open}
      style={[styles.card, { backgroundColor: palette.beige }]}
    >
      <View style={[styles.icon, { backgroundColor: palette.surface }]}>
        <Ionicons name="medkit-outline" size={22} color={palette.attentionInk} />
      </View>
      <View style={styles.flex}>
        <ThemedText variant="headline">{t('productCareTitle')}</ThemedText>
        <ThemedText variant="footnote" tone="muted">
          {t('productCareHint')}
        </ThemedText>
      </View>
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, borderRadius: radius.lg },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
