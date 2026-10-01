import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import { findProducers, isDangerous, producerName, registryRecords } from '@/lib/registry';
import type { ProductCard } from '@/lib/types';
import { radius, spacing, usePalette } from '@/theme';

/**
 * Плашка «производитель есть в реестре нарушений». Сравниваем только название производителя
 * или бренда — поэтому прямо пишем, что нарушение могли найти не у этого товара.
 */
export function RegistryNotice({ card }: { card: ProductCard }) {
  const t = useT();
  const palette = usePalette();
  const found = useMemo(() => {
    const ids = findProducers(card.brand, card.facts?.manufacturer);
    if (!ids.length) return [];
    const records = registryRecords();
    return ids.map((id) => {
      const own = records.filter((r) => r.producer === id);
      return { id, count: own.length, dangerous: own.filter(isDangerous).length };
    });
  }, [card.brand, card.facts?.manufacturer]);

  if (!found.length) return null;
  const first = found[0];

  return (
    <Pressable
      // Реестр — вкладка: возвращаемся к вкладкам и открываем её с записями производителя.
      // at меняется при каждом нажатии, чтобы повторный переход тоже сбросил фильтры дашборда.
      onPress={() =>
        router.navigate({ pathname: '/registry', params: { producer: String(first.id), at: String(Date.now()) } })
      }
      accessibilityRole="button"
      accessibilityHint={t('registryNoticeOpen')}
      style={({ pressed }) => [
        styles.box,
        { backgroundColor: palette.surface, borderColor: palette.warning },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name="alert-circle-outline" size={22} color={palette.warning} />
      <View style={styles.body}>
        <ThemedText variant="headline">{t('registryNoticeTitle')}</ThemedText>
        {found.map((f) => (
          <ThemedText key={f.id} variant="subhead">
            {t('registryNoticeLine', { name: producerName(f.id), count: f.count })}
            {f.dangerous ? t('registryNoticeDanger', { count: f.dangerous }) : ''}
          </ThemedText>
        ))}
        <ThemedText variant="footnote" tone="muted">
          {t('registryNoticeCaveat')}
        </ThemedText>
        <ThemedText variant="subhead" tone="accent">
          {t('registryNoticeOpen')}
        </ThemedText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  body: { flex: 1, gap: spacing.xs },
});
