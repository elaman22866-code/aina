import { type Href, Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Risk } from '@/constants';
import { useT } from '@/i18n';
import { fontFor, radius, spacing, usePalette } from '@/theme';

import { ProductThumb } from './product-thumb';
import { RiskDot, riskLabelKey } from './score-badge';
import { ThemedText } from './themed-text';

const SHORT_KEYS = { green: 'shortGreen', yellow: 'shortYellow', red: 'shortRed', unknown: 'shortUnknown' } as const;

/** Место строки в белой карточке списка: по нему скругляются углы и рисуется разделитель. */
export type RowPosition = 'single' | 'first' | 'middle' | 'last';

export function rowPosition(index: number, count: number): RowPosition {
  if (count <= 1) return 'single';
  return index === 0 ? 'first' : index === count - 1 ? 'last' : 'middle';
}

/**
 * Строка товара в истории, поиске и на «Главной»: фото, название и вердикт словами — точка светофора и
 * «63 из 100, есть спорное» (цвет не единственный носитель). Строки одного дня стоят в одной белой карточке
 * (`position`). `risk: null` — товар ещё не оценивали: вместо вердикта подпись, серая точка значила бы
 * «мало данных».
 */
export function ProductRow({
  risk,
  name,
  subtitle,
  score,
  image,
  barcode,
  trailing,
  href,
  position = 'single',
  onOpen,
}: {
  risk: Risk | null;
  name: string;
  subtitle?: string;
  score: number | null;
  /** Фото, если уже известно; иначе ищется в каталоге по штрихкоду */
  image?: string | null;
  barcode?: string | null;
  /** Справа: «2 ч назад», «вчера», время */
  trailing?: string;
  /** Куда ведёт строка. null — товар не открыть (нет ни id, ни штрихкода). */
  href: Href | null;
  position?: RowPosition;
  /** Вместе с переходом: поиск запоминает запрос */
  onOpen?: () => void;
}) {
  const t = useT();
  const palette = usePalette();
  // Нажатие отслеживаем сами: Slot ссылки (Link asChild) не понимает стиль-функцию `({ pressed }) => …`.
  const [pressed, setPressed] = useState(false);
  const top = position === 'single' || position === 'first';
  const bottom = position === 'single' || position === 'last';
  const verdict = risk
    ? score != null
      ? t('scoreLine', { score, verdict: t(SHORT_KEYS[risk]) })
      : t(SHORT_KEYS[risk])
    : null;
  const spoken = [name, subtitle, risk ? t(riskLabelKey(risk)) : null, score != null ? t('fitScore', { score }) : null, trailing];

  const thumb = <ProductThumb uri={image} barcode={barcode} size={54} />;
  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken.filter(Boolean).join(', ')}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      // Плоский объект, а не массив: Slot ссылки (Link asChild) массив стилей не принимает.
      style={StyleSheet.flatten([
        styles.row,
        { backgroundColor: pressed ? palette.surfaceAlt : palette.surface, borderColor: palette.border },
        top && styles.top,
        bottom && styles.bottom,
      ])}
    >
      {/* Миниатюра — источник зум-перехода iOS 18+: она «вырастает» в фото на карточке товара. */}
      {href ? (
        <Link.AppleZoom>
          <View>{thumb}</View>
        </Link.AppleZoom>
      ) : (
        thumb
      )}
      <View style={styles.body}>
        <ThemedText variant="callout" numberOfLines={2} style={styles.name}>
          {name}
        </ThemedText>
        {verdict ? (
          <View style={styles.verdict}>
            <RiskDot risk={risk!} size={9} />
            <ThemedText variant="footnote" tone="muted" numberOfLines={1} style={styles.shrink}>
              {verdict}
            </ThemedText>
          </View>
        ) : null}
        {subtitle ? (
          <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {trailing ? (
        <ThemedText variant="footnote" tone="muted" style={styles.trailing}>
          {trailing}
        </ThemedText>
      ) : null}
      {bottom ? null : <View style={[styles.divider, { backgroundColor: palette.border }]} />}
    </Pressable>
  );
  // Link с asChild: переход делает сам Link (это нужно зуму), Pressable отвечает только за вид нажатия.
  return href ? (
    <Link href={href} onPress={onOpen} asChild>
      {row}
    </Link>
  ) : (
    row
  );
}

/** Адрес карточки: по id товара, а для ещё не найденного — по штрихкоду. */
export function productHref(productId: string | null, barcode: string | null): Href | null {
  if (productId) return { pathname: '/product/[id]', params: { id: productId } };
  if (barcode) return { pathname: '/barcode/[code]', params: { code: barcode } };
  return null;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    minHeight: 76,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  top: { borderTopWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  bottom: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
    marginBottom: spacing.sm,
  },
  body: { flex: 1, gap: 3 },
  name: { ...fontFor('600') },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  shrink: { flexShrink: 1 },
  trailing: { fontVariant: ['tabular-nums'] },
  // Разделитель начинается от текста, а не от края карточки.
  divider: { position: 'absolute', left: spacing.md + 54 + spacing.md, right: spacing.md, bottom: 0, height: StyleSheet.hairlineWidth },
});
