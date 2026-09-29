import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { RiskDot } from '@/components/score-badge';
import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import type { ProductBrief } from '@/lib/assistant/tools';
import { motion, radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import type { ChatItem } from './use-chat';

/** Показываем остаток запросов к нейросети, только когда он уже заканчивается. */
const REMAINING_HINT = 5;

export function ChatMessage({ item }: { item: ChatItem }) {
  const t = useT();
  const palette = usePalette();

  if (item.role === 'user') {
    return (
      <Animated.View entering={FadeIn.duration(motion.fast)} style={[styles.bubble, styles.user, { backgroundColor: palette.accent }]}>
        <ThemedText color={palette.onAccent} selectable>
          {item.text}
        </ThemedText>
      </Animated.View>
    );
  }

  if (item.role === 'pending') {
    return (
      <View
        style={[styles.bubble, styles.assistant, styles.pending, { backgroundColor: palette.surface, borderColor: palette.border }]}
        accessibilityLiveRegion="polite"
      >
        <ActivityIndicator color={palette.accent} />
        <ThemedText variant="subhead" tone="muted">
          {t('asstThinking')}
        </ThemedText>
      </View>
    );
  }

  const note = item.note === 'limit' ? t('asstNoteLimit') : item.note === 'unavailable' ? t('asstNoteUnavailable') : null;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.base)}
      style={[styles.bubble, styles.assistant, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <ThemedText selectable>{item.text}</ThemedText>
      {item.products.length ? (
        <View style={[styles.products, { borderColor: palette.border }]}>
          {item.products.map((product) => (
            <ProductRow key={product.barcode} product={product} />
          ))}
        </View>
      ) : null}
      <View style={styles.footer}>
        <Ionicons
          name={item.mode === 'ai' ? 'sparkles-outline' : 'phone-portrait-outline'}
          size={14}
          color={palette.muted}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
        <ThemedText variant="caption" tone="muted" style={styles.footerText}>
          {note ?? t(item.mode === 'ai' ? 'asstModeAi' : 'asstModeLocal')}
        </ThemedText>
      </View>
      {item.remaining != null && item.remaining <= REMAINING_HINT ? (
        <ThemedText variant="caption" tone="muted">
          {t('asstRemaining', { count: item.remaining })}
        </ThemedText>
      ) : null}
    </Animated.View>
  );
}

/** Товар из ответа: нажатие открывает полную карточку — та же, что после скана. */
function ProductRow({ product }: { product: ProductBrief }) {
  const t = useT();
  const palette = usePalette();
  const title = product.name ?? product.barcode;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('asstOpenProduct', { name: title })}
      onPress={() => router.push({ pathname: '/product/[id]', params: { id: `off:${product.barcode}` } })}
      style={({ pressed }) => [styles.product, { backgroundColor: pressed ? palette.surfaceAlt : 'transparent' }]}
    >
      <RiskDot risk={product.risk} size={14} />
      <View style={styles.productText}>
        <ThemedText variant="callout" numberOfLines={2}>
          {title}
        </ThemedText>
        {product.brand ? (
          <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
            {product.brand}
          </ThemedText>
        ) : null}
      </View>
      {product.score != null ? (
        <ThemedText variant="headline" style={styles.score}>
          {product.score}
        </ThemedText>
      ) : null}
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  user: { alignSelf: 'flex-end', maxWidth: '85%', borderBottomRightRadius: radius.sm },
  assistant: { alignSelf: 'stretch', borderWidth: StyleSheet.hairlineWidth, borderBottomLeftRadius: radius.sm },
  pending: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, alignSelf: 'flex-start' },
  products: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: spacing.xs },
  product: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  productText: { flex: 1, gap: 2 },
  score: { fontVariant: ['tabular-nums'] },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  footerText: { flex: 1 },
});
