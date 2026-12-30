import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Link, router } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Keyframe } from 'react-native-reanimated';

import { HalalBadge } from '@/components/color-icons';
import { HalalStatusCard } from '@/components/halal-status';
import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { ProductThumb } from '@/components/product-thumb';
import { ThemedText } from '@/components/themed-text';
import { useProfile } from '@/hooks/use-profile';
import { type Messages, useT } from '@/i18n';
import { formatNumber } from '@/lib/format';
import { halalStatus, type HalalStatus } from '@/lib/halal';
import { flattenIngredients } from '@/lib/ingredient-summary';
import type { Ingredient, ProductCard } from '@/lib/types';
import { fontFor, motion, radius, shadows, spacing, TOUCH_TARGET, usePalette } from '@/theme';

const PHOTO = 132;
const TITLE_LINES = 4;

/** Фото прилетает из 92 % и проявляется: карточка читается продолжением скана. Без перелёта. */
const PHOTO_ENTER = new Keyframe({
  0: { opacity: 0, transform: [{ scale: 0.92 }] },
  100: { opacity: 1, transform: [{ scale: 1 }], easing: motion.easing },
}).duration(motion.enter);

function useAllergenNames() {
  const t = useT();
  return (codes: string[]) => codes.map((code) => t(`allergen_${code}` as 'allergen_milk').toLowerCase()).join(', ');
}

/**
 * Верх карточки: фото слева, название справа и оранжевая плашка с аллергенами из состава. Плитка с фото —
 * цель зум-перехода iOS 18+ из строки списка; где его нет (Android, после скана), `enter` включает свой вход.
 * Названия из реестра бывают на десяток строк — сворачиваем до четырёх, нажатие показывает целиком.
 */
export function ProductHead({ card, enter, favorite }: { card: ProductCard; enter: boolean; favorite?: ReactNode }) {
  const t = useT();
  const palette = usePalette();
  const names = useAllergenNames();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const photo = !!card.images.front && !failed;
  return (
    <View style={styles.head}>
      <View>
        <Link.AppleZoomTarget>
          <Animated.View
            entering={enter ? PHOTO_ENTER : undefined}
            style={[
              styles.photo,
              shadows.card,
              { backgroundColor: photo ? palette.photoBackdrop : palette.surface, borderColor: palette.border },
            ]}
          >
            <ProductThumb uri={card.images.front} size={PHOTO - spacing.md} style={styles.photoThumb} onError={() => setFailed(true)} />
          </Animated.View>
        </Link.AppleZoomTarget>
        <View style={styles.favorite}>{favorite}</View>
      </View>
      <View style={styles.headTexts}>
        <ThemedText
          variant="title3"
          accessibilityRole="header"
          numberOfLines={open ? undefined : TITLE_LINES}
          onPress={() => setOpen((value) => !value)}
          style={styles.bold}
        >
          {card.name ?? card.barcode ?? t('appName')}
        </ThemedText>
        <ThemedText variant="subhead" tone="muted">
          {[card.brand, card.quantity].filter(Boolean).join(', ')}
        </ThemedText>
        {card.allergens.contains.length ? (
          <View style={[styles.contains, { backgroundColor: palette.attentionSoft }]}>
            <Icon name="alert" size={20} color={palette.attentionInk} />
            <ThemedText variant="footnote" color={palette.attentionInk} style={[styles.flex, styles.semibold]}>
              {t('productContains', { items: names(card.allergens.contains) })}
            </ThemedText>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Есть ли в строке состава (вместе с вложенными) спорное или вредное. */
function markOf(item: Ingredient): 'red' | 'yellow' | null {
  const risks = flattenIngredients([item]).map((row) => row.risk);
  return risks.includes('red') ? 'red' : risks.includes('yellow') ? 'yellow' : null;
}

/**
 * Таблица «что внутри»: штрихкод, начало состава с подсветкой спорного, КБЖУ и аллергены. Строк без данных
 * нет вовсе. Подсветка подписана — цвет не единственный носитель; полный разбор — на вкладке «Состав».
 */
export function FactsTable({ card, onShowAll }: { card: ProductCard; onShowAll: () => void }) {
  const t = useT();
  const palette = usePalette();
  const names = useAllergenNames();
  const { profile } = useProfile();
  const [copied, setCopied] = useState(false);
  const marks = useMemo(() => card.ingredients.map((item) => ({ name: item.name, mark: markOf(item) })), [card.ingredients]);
  const nutriments = card.facts?.nutriments;

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = () => {
    if (!card.barcode) return;
    Clipboard.setStringAsync(card.barcode)
      .then(() => {
        Haptics.selectionAsync().catch(() => {});
        setCopied(true);
      })
      .catch(() => {});
  };

  const macros = (
    [
      ['nutrientProteins', nutriments?.proteins],
      ['nutrientFat', nutriments?.fat],
      ['nutrientCarbohydrates', nutriments?.carbohydrates],
    ] as [keyof Messages, number | null | undefined][]
  ).filter((row): row is [keyof Messages, number] => row[1] != null);
  const energy = nutriments?.energyKcal;

  const rows: { key: string; label: string; hint?: string; body: ReactNode }[] = [];
  if (card.barcode)
    rows.push({
      key: 'barcode',
      label: t('factsBarcode'),
      body: (
        <View style={styles.inline}>
          <ThemedText variant="callout" style={[styles.flex, styles.digits]} selectable>
            {card.barcode}
          </ThemedText>
          <Pressable
            onPress={copy}
            hitSlop={spacing.md}
            accessibilityRole="button"
            accessibilityLabel={copied ? t('factsCopied') : t('factsCopy')}
          >
            <Icon name={copied ? 'check' : 'copy'} size={20} color={copied ? palette.accent : palette.muted} />
          </Pressable>
        </View>
      ),
    });
  if (marks.length)
    rows.push({
      key: 'ingredients',
      label: t('factsIngredients'),
      body: (
        <View style={styles.stack}>
          <ThemedText variant="callout" numberOfLines={5}>
            {marks.map(({ name, mark }, index) => (
              <Text key={`${name}-${index}`}>
                {index ? ', ' : ''}
                <Text style={mark ? { backgroundColor: mark === 'red' ? palette.dangerSoft : palette.highlight } : undefined}>{name}</Text>
              </Text>
            ))}
          </ThemedText>
          {marks.some((row) => row.mark) ? (
            <ThemedText variant="caption" tone="muted">
              {t('factsMarked')}
            </ThemedText>
          ) : null}
          <Pressable onPress={onShowAll} accessibilityRole="button" hitSlop={spacing.sm} style={styles.link}>
            <ThemedText variant="callout" tone="accent" style={styles.semibold}>
              {t('factsAllIngredients')}
            </ThemedText>
          </Pressable>
        </View>
      ),
    });
  if (macros.length || energy != null)
    rows.push({
      key: 'nutrition',
      label: t('factsNutrition'),
      hint: energy != null ? `${t('factsPer100')}, ${formatNumber(energy, profile.lang)} ${t('unitKcal')}` : t('factsPer100'),
      body: (
        <View style={styles.stack}>
          {macros.map(([key, amount]) => (
            <ThemedText key={key} variant="callout" style={styles.digits}>
              {t(key)}: {formatNumber(amount, profile.lang)} {t('unitGram')}
            </ThemedText>
          ))}
        </View>
      ),
    });
  const { contains, may_contain: may } = card.allergens;
  if (contains.length || may.length)
    rows.push({
      key: 'allergens',
      label: t('allergensTitle'),
      body: (
        <View style={styles.stack}>
          {contains.length ? <ThemedText variant="callout">{t('productContains', { items: names(contains) })}</ThemedText> : null}
          {may.length ? <ThemedText variant="callout">{t('productMayContain', { items: names(may) })}</ThemedText> : null}
        </View>
      ),
    });

  if (!rows.length) return null;
  return (
    <View style={[styles.table, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      {rows.map((row, index) => (
        <View
          key={row.key}
          style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }]}
        >
          <View style={styles.label}>
            <ThemedText variant="callout" style={styles.semibold}>
              {row.label}
            </ThemedText>
            {row.hint ? (
              <ThemedText variant="footnote" tone="muted">
                {row.hint}
              </ThemedText>
            ) : null}
          </View>
          <View style={styles.flex}>{row.body}</View>
        </View>
      ))}
    </View>
  );
}

function halalKey(status: HalalStatus): keyof Messages {
  if (status.kind === 'brand') return status.expired ? 'halalChipExpired' : 'halalChipBrand';
  return status.kind === 'label' ? 'halalChipLabel' : 'halalChipUnknown';
}

/** HALAL одной строкой; нажатие раскрывает статус с источником и ссылкой на реестр. */
export function HalalLine({ card }: { card: ProductCard }) {
  const t = useT();
  const palette = usePalette();
  const [open, setOpen] = useState(false);
  const status = useMemo(() => halalStatus(card.facts, new Date()), [card.facts]);
  const text = t('halalStatusLine', { status: t(halalKey(status)) });
  return (
    <View style={styles.halal}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`HALAL. ${text}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((value) => !value)}
        scaleTo={0.985}
        style={[styles.line, { backgroundColor: palette.accentSoft }]}
      >
        <HalalBadge size={42} />
        <View style={styles.flex}>
          <ThemedText variant="headline">HALAL</ThemedText>
          <ThemedText variant="subhead">{text}</ThemedText>
        </View>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={palette.accent} />
      </PressableScale>
      {open ? <HalalStatusCard status={status} /> : null}
    </View>
  );
}

/** Сколько раз товар проверяли на этом телефоне — вход во вкладку «История». */
export function ChecksLine({ count }: { count: number }) {
  const t = useT();
  const palette = usePalette();
  if (!count) return null;
  return (
    <PressableScale
      accessibilityRole="button"
      onPress={() => router.navigate('/history')}
      scaleTo={0.985}
      style={[styles.line, styles.bordered, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
    >
      <View style={styles.flex}>
        <ThemedText variant="headline">{t('productChecks')}</ThemedText>
        <ThemedText variant="subhead" tone="muted">
          {t('productChecksCount', { count })}
        </ThemedText>
      </View>
      <Icon name="forward" size={20} color={palette.accent} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { ...fontFor('700', 'display') },
  semibold: { ...fontFor('600') },
  digits: { fontVariant: ['tabular-nums'] },
  head: { flexDirection: 'row', gap: spacing.lg },
  photo: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Плитку фото заменяет белая подложка: своя рамка и фон плитки здесь не нужны.
  photoThumb: { backgroundColor: 'transparent', borderWidth: 0 },
  favorite: { position: 'absolute', top: spacing.xs, right: spacing.xs },
  headTexts: { flex: 1, gap: spacing.xs },
  contains: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    marginTop: spacing.xs,
  },
  table: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md + 2 },
  label: { width: 118, gap: 2 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stack: { gap: spacing.xs },
  link: { alignSelf: 'flex-start' },
  halal: { gap: spacing.sm },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET + spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
  },
  bordered: { borderWidth: StyleSheet.hairlineWidth },
});
