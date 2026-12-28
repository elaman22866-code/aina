import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { label, producerName, type RegistryFilters } from '@/lib/registry';
import { VIOLATION_TEXT } from '@/lib/registry-text';
import { fontFor, radius, REGISTRY_HERO, spacing, TOUCH_TARGET, typography } from '@/theme';

import { dashStyles, Segmented, useFillSize, useSvgId } from './parts';
import { useDash } from './use-dash';

export type PickerKind = 'country' | 'category' | 'violation' | 'region';
export type ChipKey = keyof RegistryFilters;

type YearTab = 'all' | '2025' | '2026';

/**
 * Шапка дашборда: градиент, заголовок, фильтры (год, четыре списка, поиск) и снятые
 * фильтры «таблетками» с крестиком. Поиск применяется через 200 мс после ввода.
 */
export const Hero = memo(function Hero({
  filters,
  onYear,
  onQuery,
  onPicker,
  onClear,
  onClearAll,
}: {
  filters: RegistryFilters;
  onYear: (year: number | null) => void;
  onQuery: (query: string) => void;
  onPicker: (kind: PickerKind) => void;
  onClear: (key: ChipKey) => void;
  onClearAll: () => void;
}) {
  const { t, lang, colors } = useDash();
  const [text, setText] = useState(filters.query);
  const [appliedQuery, setAppliedQuery] = useState(filters.query);

  // Фильтр поиска сняли «таблеткой» или «Сбросить всё» — очищаем и поле. Делается при отрисовке,
  // а не в эффекте: так React сразу перерисует шапку с пустым полем, без лишнего кадра.
  if (filters.query !== appliedQuery) {
    setAppliedQuery(filters.query);
    if (!filters.query) setText('');
  }

  useEffect(() => {
    if (text === filters.query) return;
    const timer = setTimeout(() => onQuery(text), 200);
    return () => clearTimeout(timer);
  }, [text, filters.query, onQuery]);

  const chips: [ChipKey, string][] = [];
  if (filters.year != null) chips.push(['year', t('registryChipYear', { value: filters.year })]);
  if (filters.country != null) chips.push(['country', t('registryChipCountry', { value: label('countries', filters.country, lang) })]);
  if (filters.category != null)
    chips.push(['category', t('registryChipCategory', { value: label('categories', filters.category, lang) })]);
  if (filters.violation != null) chips.push(['violation', t('registryChipViolation', { value: t(VIOLATION_TEXT[filters.violation]) })]);
  if (filters.region != null) chips.push(['region', t('registryChipRegion', { value: label('regions', filters.region, lang) })]);
  if (filters.producer != null) chips.push(['producer', t('registryChipProducer', { value: producerName(filters.producer) })]);
  if (filters.query) chips.push(['query', t('registryChipQuery', { value: filters.query.trim() })]);

  const pickers: { kind: PickerKind; title: string; text: string | null }[] = [
    {
      kind: 'country',
      title: t('registryFilterCountry'),
      text: filters.country == null ? null : label('countries', filters.country, lang),
    },
    {
      kind: 'category',
      title: t('registryFilterCategory'),
      text: filters.category == null ? null : label('categories', filters.category, lang),
    },
    {
      kind: 'violation',
      title: t('registryFilterViolation'),
      text: filters.violation == null ? null : t(VIOLATION_TEXT[filters.violation]),
    },
    {
      kind: 'region',
      title: t('registryFilterRegion'),
      text: filters.region == null ? null : label('regions', filters.region, lang),
    },
  ];
  const placeholders: Record<PickerKind, string> = {
    country: t('registryAllCountries'),
    category: t('registryAllCategories'),
    violation: t('registryAllViolations'),
    region: t('registryAllRegions'),
  };

  return (
    <View style={styles.hero}>
      <HeroBackground />

      <View style={styles.titles}>
        <ThemedText variant="footnote" color={colors.gold} style={styles.eyebrow}>
          {t('registryEyebrow')}
        </ThemedText>
        <ThemedText variant="title1" color={REGISTRY_HERO.text} accessibilityRole="header">
          {t('registryHeading')}
        </ThemedText>
        <ThemedText variant="subhead" color={REGISTRY_HERO.textMuted}>
          {t('registryLead')}
        </ThemedText>
      </View>

      <Segmented<YearTab>
        onHero
        value={filters.year == null ? 'all' : (String(filters.year) as YearTab)}
        onChange={(v) => onYear(v === 'all' ? null : Number(v))}
        options={[
          { value: 'all', label: t('registryAllYears') },
          { value: '2025', label: '2025' },
          { value: '2026', label: '2026' },
        ]}
      />

      <View style={styles.pickers}>
        {pickers.map((p) => (
          <Pressable
            key={p.kind}
            onPress={() => onPicker(p.kind)}
            accessibilityRole="button"
            accessibilityLabel={`${p.title}: ${p.text ?? placeholders[p.kind]}`}
            style={({ pressed }) => [styles.field, styles.picker, pressed && styles.pressed]}
          >
            <ThemedText
              variant="footnote"
              color={REGISTRY_HERO.fieldText}
              numberOfLines={1}
              style={[dashStyles.flex, p.text != null && dashStyles.semibold]}
            >
              {p.text ?? placeholders[p.kind]}
            </ThemedText>
            <Icon name="chevron-down" size={16} color={REGISTRY_HERO.fieldPlaceholder} />
          </Pressable>
        ))}
      </View>

      <View style={styles.field}>
        <Icon name="search" size={16} color={REGISTRY_HERO.fieldPlaceholder} />
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={t('registrySearch')}
          placeholderTextColor={REGISTRY_HERO.fieldPlaceholder}
          accessibilityLabel={t('registrySearch')}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.input, { color: REGISTRY_HERO.fieldText }]}
        />
        {text ? (
          <Pressable
            onPress={() => setText('')}
            hitSlop={spacing.sm}
            accessibilityRole="button"
            accessibilityLabel={t('registrySearchClear')}
          >
            <Icon name="close-circle" size={18} color={REGISTRY_HERO.fieldPlaceholder} />
          </Pressable>
        ) : null}
      </View>

      {chips.length ? (
        <View style={dashStyles.wrap}>
          {chips.map(([key, chip]) => (
            <Pressable
              key={key}
              onPress={() => onClear(key)}
              accessibilityRole="button"
              accessibilityLabel={t('registryChipRemove', { value: chip })}
              style={({ pressed }) => [styles.chip, { borderColor: colors.gold }, pressed && styles.pressed]}
            >
              <ThemedText variant="footnote" color={REGISTRY_HERO.fieldText} numberOfLines={1} style={styles.chipText}>
                {chip}
              </ThemedText>
              <ThemedText variant="footnote" color={REGISTRY_HERO.fieldText}>
                ✕
              </ThemedText>
            </Pressable>
          ))}
          <Pressable onPress={onClearAll} accessibilityRole="button" hitSlop={spacing.sm} style={styles.reset}>
            <ThemedText variant="footnote" color={REGISTRY_HERO.text} style={styles.underline}>
              {t('registryResetAll')}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});

/**
 * Фон шапки как в исходном дашборде: диагональный градиент, свечение в правом верхнем углу
 * и золотой круг. Слой сам меряет себя: шапка растёт, когда появляются «таблетки» фильтров.
 */
export function HeroBackground() {
  const { colors } = useDash();
  const id = useSvgId('hero');
  const [{ width, height }, onLayout] = useFillSize();
  return (
    <View style={dashStyles.fillLayer} onLayout={onLayout}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={`${id}-l`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={colors.heroFrom} />
              <Stop offset="1" stopColor={colors.heroTo} />
            </LinearGradient>
            <RadialGradient id={`${id}-r`} cx="1" cy="0" r="1.3" fx="1" fy="0">
              <Stop offset="0" stopColor={colors.heroGlow} stopOpacity={1} />
              <Stop offset="0.55" stopColor={colors.heroGlow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${id}-l)`} />
          <Rect width={width} height={height} fill={`url(#${id}-r)`} />
          <Circle cx={width - 70} cy={height - 50} r={130} fill={colors.gold} opacity={0.22} />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg, overflow: 'hidden', padding: spacing.lg, paddingTop: spacing.xl, gap: spacing.lg },
  titles: { gap: spacing.sm },
  // Подпись над заголовком — обычным регистром и шрифтом приложения: моноширинный капслок с разрядкой
  // читался как «шаблонный дашборд», а не как часть AINA.
  eyebrow: { fontWeight: '600' },
  pickers: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: REGISTRY_HERO.field,
  },
  picker: { flexBasis: '45%', flexGrow: 1 },
  input: { flex: 1, minHeight: TOUCH_TARGET, fontSize: typography.subhead.fontSize, paddingVertical: 0, ...fontFor('400') },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: '100%',
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.pill,
    backgroundColor: REGISTRY_HERO.chip,
  },
  chipText: { flexShrink: 1 },
  reset: { minHeight: 32, justifyContent: 'center', paddingHorizontal: spacing.xs },
  underline: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.8 },
});
