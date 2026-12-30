import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { SectionTitle } from '@/components/ui';
import { useAlternatives } from '@/hooks/use-alternatives';
import { useT } from '@/i18n';
import type { ProductCard } from '@/lib/types';
import { ProductRow, rowPosition } from '@/components/product-row';
import { spacing } from '@/theme';

/**
 * «Чем заменить» под вкладками карточки: товары того же типа с составом лучше и без ваших аллергенов
 * (`lib/alternatives.ts`). Пока соседи разбираются, блока нет — он появляется готовым, а не скелетом,
 * который мог бы исчезнуть: у зелёного товара или редкого типа замен нет вовсе.
 */
export function Alternatives({ card }: { card: ProductCard }) {
  const t = useT();
  const items = useAlternatives(card);
  if (!items?.length) return null;
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <SectionTitle icon="swap-horizontal" tint="teal">
          {t('altTitle')}
        </SectionTitle>
        <ThemedText variant="footnote" tone="muted">
          {t('altHint')}
        </ThemedText>
      </View>
      {/* Строки списка сами держат отступы от края экрана, а лист карточки уже с отступом. */}
      <View style={styles.rows}>
        {items.map((item, index) => (
          <ProductRow
            key={item.id}
            risk={item.overall}
            name={item.name}
            subtitle={[item.brand, item.quantity].filter(Boolean).join(' · ') || item.barcode}
            score={item.score}
            image={item.image}
            barcode={item.barcode}
            href={{ pathname: '/product/[id]', params: { id: item.id } }}
            position={rowPosition(index, items.length)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  head: { gap: spacing.xs },
  rows: { marginHorizontal: -spacing.lg },
});
