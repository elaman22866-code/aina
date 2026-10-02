import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { HeroGradient } from '@/components/gradient';
import { RiskDot, ScorePill } from '@/components/score-badge';
import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import type { ProductBrief } from '@/lib/assistant/tools';
import { HERO_INK, motion, radius, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { TypingDots } from './typing-dots';
import type { ChatItem } from './use-chat';

/** Показываем остаток запросов к нейросети, только когда он уже заканчивается. */
const REMAINING_HINT = 5;

/**
 * Свой вопрос и ответ въезжают снизу — оттуда, где поле ввода: видно, куда ушёл вопрос
 * и откуда пришёл ответ. «Печатает…» просто проявляется на месте.
 */
const MESSAGE_ENTER = FadeInDown.duration(motion.enter).easing(motion.easing);
const PENDING_ENTER = FadeIn.duration(motion.base);

/**
 * «Лицо» ассистента у каждого ответа: градиентный кружок с искрами — тот же градиент, что у шапок.
 * Сразу видно, где говорит ассистент, а где вы, даже при беглом пролистывании.
 */
function AssistantAvatar() {
  return (
    <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <HeroGradient circles={false} />
      <Ionicons name="sparkles" size={15} color={HERO_INK.text} />
    </View>
  );
}

export function ChatMessage({ item }: { item: ChatItem }) {
  const t = useT();
  const palette = usePalette();

  if (item.role === 'user') {
    // Ваш вопрос — в фирменном градиенте: он «ваш», а ответ ассистента — на светлой карточке.
    return (
      <Animated.View entering={MESSAGE_ENTER} style={[styles.bubble, styles.user]}>
        <HeroGradient circles={false} glow={null} />
        <ThemedText color={HERO_INK.text} selectable>
          {item.text}
        </ThemedText>
      </Animated.View>
    );
  }

  if (item.role === 'pending') {
    return (
      <Animated.View entering={PENDING_ENTER} style={styles.assistantRow} accessibilityLiveRegion="polite">
        <AssistantAvatar />
        <View style={[styles.bubble, styles.assistant, styles.pending, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <TypingDots />
          <ThemedText variant="subhead" tone="muted">
            {t('asstThinking')}
          </ThemedText>
        </View>
      </Animated.View>
    );
  }

  const note = item.note === 'limit' ? t('asstNoteLimit') : item.note === 'unavailable' ? t('asstNoteUnavailable') : null;
  return (
    <Animated.View entering={MESSAGE_ENTER} style={styles.assistantRow}>
      <AssistantAvatar />
      <View style={[styles.bubble, styles.assistant, styles.grow, { backgroundColor: palette.surface, borderColor: palette.border }]}>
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
      </View>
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
      {product.score != null ? <ScorePill score={product.score} risk={product.risk} /> : null}
      <Ionicons name="chevron-forward" size={18} color={palette.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: radius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.sm },
  // overflow — чтобы градиент вопроса не выходил за скруглённые углы пузыря.
  user: { alignSelf: 'flex-end', maxWidth: '85%', borderBottomRightRadius: radius.sm, overflow: 'hidden' },
  assistant: { borderWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: radius.sm },
  assistantRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  grow: { flex: 1 },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  pending: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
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
