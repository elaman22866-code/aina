import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import type { Risk } from '@/constants';
import { type Messages, useT } from '@/i18n';
import type { Ingredient } from '@/lib/types';
import { radius, RISK_COLORS, shadows, spacing, usePalette } from '@/theme';

// Подписи для одного вещества, а не для товара: «Без вредных добавок» на самой добавке звучит странно.
const ITEM_RISK_KEY = {
  green: 'itemRiskGreen',
  yellow: 'itemRiskYellow',
  red: 'itemRiskRed',
  unknown: 'itemRiskUnknown',
} as const satisfies Record<Risk, keyof Messages>;

const capitalize = (value: string) => (value ? value[0].toLocaleUpperCase() + value.slice(1) : value);

/**
 * Лист с подробностями об ингредиенте или добавке.
 *
 * Пояснения берутся из словаря. Если его там нет — так и пишем: выдумывать объяснение
 * про вещество, которое человек собирается съесть, нельзя.
 */
export function DetailSheet({ item, onClose }: { item: Ingredient | null; onClose: () => void }) {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();

  const risk = item?.risk ?? 'unknown';
  const match = item?.match ?? null;
  const isAdditive = match?.kind === 'additive';

  return (
    <Modal visible={item !== null} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('close')} accessibilityRole="button" />
      <View
        style={[
          styles.sheet,
          shadows.sheet,
          { backgroundColor: palette.surface, paddingBottom: insets.bottom + spacing.lg },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: palette.border }]} />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View style={[styles.riskChip, { backgroundColor: RISK_COLORS[risk].fill }]}>
              <ThemedText variant="footnote" color={RISK_COLORS[risk].onFill}>
                {t(ITEM_RISK_KEY[risk])}
              </ThemedText>
            </View>
            {isAdditive ? (
              <ThemedText variant="footnote" tone="muted">
                {match.key}
              </ThemedText>
            ) : null}
          </View>

          <ThemedText variant="title2">{capitalize(match?.name ?? item?.name ?? '')}</ThemedText>
          {item && item.text !== (match?.name ?? item.name) ? (
            <ThemedText variant="footnote" tone="muted">
              {item.text}
            </ThemedText>
          ) : null}

          <ThemedText variant="section" tone="muted">
            {t('additiveRiskTitle')}
          </ThemedText>
          <ThemedText variant="body" tone={match?.explanation ? 'default' : 'muted'}>
            {match?.explanation ?? t('additiveNoExplanation')}
          </ThemedText>

          {match?.allergens.length ? (
            <>
              <ThemedText variant="section" tone="muted">
                {t('allergensTitle')}
              </ThemedText>
              <ThemedText variant="body">
                {match.allergens.map((code) => t(`allergen_${code}` as 'allergen_milk')).join(', ')}
              </ThemedText>
            </>
          ) : null}

          <Button title={t('close')} variant="secondary" onPress={onClose} />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    maxHeight: '75%',
    paddingTop: spacing.sm,
  },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: spacing.sm },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  riskChip: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
