import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import { catalogStores, type StorePage } from '@/lib/catalog';
import { radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

/** Как называть магазин на кнопке. Неизвестный магазин показываем адресом сайта. */
const STORE_NAMES: Record<string, string> = {
  'arbuz.kz': 'Arbuz.kz',
  'galmart.kz': 'Galmart',
  'b2bcompany.kz': 'B2BCompany',
};

/**
 * «Где купить»: магазины Казахстана, на сайтах которых товар продавался (каталог, таблица
 * product_stores). Нажатие открывает страницу товара в магазине — цену и наличие показывает он сам:
 * у нас их нет, а устаревшая цена хуже никакой.
 */
export function WhereToBuy({ barcode }: { barcode: string | null }) {
  const t = useT();
  const palette = usePalette();
  const [pages, setPages] = useState<{ barcode: string; items: StorePage[] } | null>(null);

  useEffect(() => {
    if (!barcode) return;
    let alive = true;
    catalogStores(barcode)
      .then((items) => {
        if (alive) setPages({ barcode, items });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [barcode]);

  const items = pages?.barcode === barcode ? pages.items : [];
  if (!items.length) return null;

  return (
    <View style={styles.block}>
      <ThemedText variant="footnote" tone="muted" style={styles.label}>
        {t('storesTitle')}
      </ThemedText>
      <View style={styles.chips}>
        {items.map((page) => {
          const name = STORE_NAMES[page.store] ?? page.store;
          return (
            <Pressable
              key={page.store}
              onPress={() => Linking.openURL(page.url).catch(() => {})}
              accessibilityRole="link"
              accessibilityLabel={name}
              accessibilityHint={t('storesHint')}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: pressed ? palette.accentSoft : palette.surface, borderColor: palette.border },
              ]}
            >
              <Ionicons name="bag-handle-outline" size={16} color={palette.accentInk} />
              <ThemedText variant="subhead" color={palette.accentInk} style={styles.chipText}>
                {name}
              </ThemedText>
              <Ionicons name="open-outline" size={14} color={palette.muted} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.xs },
  label: { fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: TOUCH_TARGET - 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontWeight: '600' },
});
