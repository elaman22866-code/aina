import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import type { IconName } from '@/components/ui';
import type { Lang } from '@/constants';
import {
  hazardCounts,
  localUnit,
  RASFF,
  RASFF_DEFAULT,
  type RasffFilters,
  type RasffFinding,
  type RasffItem,
  rasffItems,
  rasffLabel,
  type RasffRole,
  rasffUrl,
  riskTone,
  roleCount,
  selectRasff,
  tri,
  yearCounts,
} from '@/lib/rasff';
import { fontFor, radius, REGISTRY_HERO, spacing, TOUCH_TARGET } from '@/theme';

import { HeroBackground } from '../registry/hero';
import { Badge, DashButton, dashStyles, EmptyNote, Panel, Segmented } from '../registry/parts';
import { useDash } from '../registry/use-dash';

/** Сколько карточек показывать сразу и сколько добавлять кнопкой «Показать ещё». */
const PAGE = 12;

/** «2026-09-16» → «16.09.2026» */
const dmy = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;

/**
 * Уведомления RASFF (ЕС) о Казахстане — второй источник вкладки «Реестр» рядом с реестром КСЭК.
 * Два списка: продукты из Казахстана и продукты, которые попали в Казахстан. Год и вид опасности
 * фильтруют список; повторное нажатие снимает фильтр, как в дашборде КСЭК.
 */
export function RasffScreen({ header }: { header?: ReactNode }) {
  const { t, tc, lang, colors } = useDash();
  const insets = useSafeAreaInsets();
  const items = rasffItems();
  const [filters, setFilters] = useState<RasffFilters>(RASFF_DEFAULT);
  const [shown, setShown] = useState(PAGE);

  const byRole = useMemo(() => items.filter((i) => i.role === filters.role), [items, filters.role]);
  const years = useMemo(() => yearCounts(selectRasff(items, { ...filters, year: null })), [items, filters]);
  const hazards = useMemo(() => hazardCounts(selectRasff(items, { ...filters, hazard: null })), [items, filters]);
  const list = useMemo(() => selectRasff(items, filters), [items, filters]);

  const update = useCallback((patch: Partial<RasffFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setShown(PAGE);
  }, []);
  const setRole = useCallback((role: RasffRole) => update({ role, hazard: null, year: null }), [update]);
  const toggleYear = (year: number) => update({ year: filters.year === year ? null : year });
  const toggleHazard = (key: string) => update({ hazard: filters.hazard === key ? null : key });
  const filtered = filters.year != null || filters.hazard != null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md }]}>
        {header}

        <View style={styles.hero}>
          <HeroBackground />
          <View style={styles.titles}>
            <ThemedText variant="footnote" color={colors.gold} style={dashStyles.semibold}>
              {t('rasffEyebrow')}
            </ThemedText>
            <ThemedText variant="title1" color={REGISTRY_HERO.text} accessibilityRole="header">
              {t('rasffHeading')}
            </ThemedText>
            <ThemedText variant="subhead" color={REGISTRY_HERO.textMuted}>
              {t('rasffLead')}
            </ThemedText>
          </View>
          <Segmented<RasffRole>
            onHero
            stretch
            value={filters.role}
            onChange={setRole}
            options={[
              { value: 'origin', label: `${t('rasffRoleOrigin')} · ${roleCount(items, 'origin')}` },
              { value: 'distribution', label: `${t('rasffRoleDistribution')} · ${roleCount(items, 'distribution')}` },
            ]}
          />
          <ThemedText variant="footnote" color={REGISTRY_HERO.textMuted}>
            {t(filters.role === 'origin' ? 'rasffRoleOriginLead' : 'rasffRoleDistributionLead')}{' '}
            {tc('rasffCount', byRole.length)}.
          </ThemedText>
        </View>

        <Panel title={t('rasffByYear')} lead={t('rasffByYearLead')}>
          <YearBars years={years} selected={filters.year} onPick={toggleYear} />
        </Panel>

        <Panel title={t('rasffHazards')} lead={t('rasffHazardsLead')} mark={colors.gold}>
          <View style={styles.hazards}>
            {hazards.map((h) => (
              <HazardRow
                key={h.key}
                label={rasffLabel('hazards', h.key, lang)}
                count={h.count}
                max={hazards[0]?.count ?? 1}
                selected={filters.hazard === h.key}
                onPress={() => toggleHazard(h.key)}
              />
            ))}
          </View>
        </Panel>

        <NotesPanel />

        <Panel
          title={`${t('rasffList')} · ${list.length}`}
          lead={
            filtered
              ? [filters.year != null ? t('rasffFilterYear', { year: filters.year }) : null, filters.hazard ? rasffLabel('hazards', filters.hazard, lang) : null]
                  .filter(Boolean)
                  .join(' · ')
              : undefined
          }
          tools={filtered ? <DashButton title={t('rasffReset')} onPress={() => update({ year: null, hazard: null })} /> : undefined}
        >
          {list.length === 0 ? <EmptyNote text={t('rasffEmpty')} /> : null}
          {list.slice(0, shown).map((item) => (
            <NotificationCard key={item.id} item={item} />
          ))}
          {list.length > shown ? (
            <DashButton
              title={t('rasffShowMore', { count: Math.min(PAGE, list.length - shown) })}
              onPress={() => setShown((n) => n + PAGE)}
            />
          ) : null}
        </Panel>

        <ThemedText variant="caption" color={colors.muted} style={[styles.footer, { borderTopColor: colors.line }]}>
          {t('rasffFooter', { date: dmy(RASFF.fetched) })}
        </ThemedText>
      </ScrollView>
    </View>
  );
}

/** Столбики по годам: число над столбиком и год под ним, выбранный — золотой. Пустой год — тонкая черта. */
function YearBars({
  years,
  selected,
  onPick,
}: {
  years: { year: number; count: number }[];
  selected: number | null;
  onPick: (year: number) => void;
}) {
  const { t, tc, colors } = useDash();
  const max = Math.max(1, ...years.map((y) => y.count));
  return (
    <View style={styles.bars}>
      {years.map((y) => {
        const active = selected === y.year;
        const dim = selected != null && !active;
        return (
          <Pressable
            key={y.year}
            onPress={() => onPick(y.year)}
            disabled={y.count === 0}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled: y.count === 0 }}
            accessibilityLabel={`${t('rasffFilterYear', { year: y.year })}: ${tc('rasffCount', y.count)}`}
            style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
          >
            <ThemedText variant="caption" color={dim ? colors.muted : colors.text} style={dashStyles.mono}>
              {y.count || ''}
            </ThemedText>
            <View
              style={[
                styles.barFill,
                {
                  height: y.count ? Math.max(6, (y.count / max) * 72) : 2,
                  backgroundColor: active ? colors.gold : y.count ? colors.accent : colors.line,
                  opacity: dim ? 0.35 : 1,
                },
              ]}
            />
            <ThemedText variant="caption" color={active ? colors.text : colors.muted} style={[dashStyles.mono, active && dashStyles.semibold]}>
              {y.year}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

function HazardRow({
  label,
  count,
  max,
  selected,
  onPress,
}: {
  label: string;
  count: number;
  max: number;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useDash();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}: ${count}`}
      style={({ pressed }) => [
        styles.hazard,
        { backgroundColor: selected ? colors.goldSoft : 'transparent', borderColor: selected ? colors.gold : 'transparent' },
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.hazardHead}>
        {selected ? <Icon name="checkmark" size={14} color={colors.goldInk} /> : null}
        <ThemedText variant="subhead" color={colors.text} style={[dashStyles.flex, selected && dashStyles.semibold]} numberOfLines={2}>
          {label}
        </ThemedText>
        <ThemedText variant="subhead" color={colors.text} style={[dashStyles.mono, dashStyles.semibold]}>
          {count}
        </ThemedText>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
        <View style={[styles.trackFill, { width: `${(count / max) * 100}%`, backgroundColor: selected ? colors.gold : colors.accent }]} />
      </View>
    </Pressable>
  );
}

/** Чем уведомление RASFF отличается от записи КСЭК и чего оно не утверждает. */
function NotesPanel() {
  const { t, colors } = useDash();
  const rows: { icon: IconName; title: string; text: string }[] = [
    { icon: 'cube-outline', title: t('rasffNoteBatch'), text: t('rasffNoteBatchText') },
    { icon: 'information-circle', title: t('rasffNoteKsek'), text: t('rasffNoteKsekText') },
    { icon: 'help-circle', title: t('rasffNoteNone'), text: t('rasffNoteNoneText') },
  ];
  return (
    <Panel
      title={t('rasffNoteTitle')}
      mark={colors.good}
      tools={<DashButton title={t('rasffOfficial')} onPress={() => Linking.openURL('https://webgate.ec.europa.eu/rasff-window/screen/search')} />}
    >
      {rows.map((row) => (
        <View key={row.title} style={styles.note}>
          <View style={[styles.noteIcon, { backgroundColor: colors.surfaceAlt }]}>
            <Icon name={row.icon} size={18} color={colors.muted} />
          </View>
          <View style={dashStyles.flex}>
            <ThemedText variant="subhead" color={colors.text} style={dashStyles.heavy}>
              {row.title}
            </ThemedText>
            <ThemedText variant="footnote" color={colors.muted}>
              {row.text}
            </ThemedText>
          </View>
        </View>
      ))}
    </Panel>
  );
}

/** «215 мг/кг · норма 150 мг/кг», «обнаружено · не допускается». */
function findingValue(f: RasffFinding, t: ReturnType<typeof useDash>['t'], lang: Lang): string {
  const parts: string[] = [];
  if (f.r === '@detected') parts.push(t('rasffDetected'));
  else if (f.r) parts.push(`${f.r} ${localUnit(f.u ?? '', lang)}`.trim());
  if (f.m === '@absent') parts.push(t('rasffAbsent'));
  else if (f.m) parts.push(t('rasffLimit', { value: `${f.m} ${localUnit(f.mu ?? '', lang)}`.trim() }));
  return parts.join(' · ');
}

const countryList = (codes: string[], lang: Lang) => codes.map((c) => rasffLabel('countries', c, lang)).join(', ');

function NotificationCard({ item }: { item: RasffItem }) {
  const { t, lang, colors } = useDash();
  const tone = riskTone(item.risk);
  const riskColors =
    tone === 'danger'
      ? { bg: colors.dangerSoft, fg: colors.danger }
      : tone === 'attention'
        ? { bg: colors.goldSoft, fg: colors.goldInk }
        : { bg: colors.surfaceAlt, fg: colors.textAlt };
  return (
    <View style={[styles.card, { borderColor: colors.line, backgroundColor: colors.surface }]}>
      <View style={dashStyles.wrap}>
        <ThemedText variant="caption" color={colors.muted} style={dashStyles.mono}>
          {dmy(item.date)} · № {item.ref}
        </ThemedText>
        <Badge label={rasffLabel('risks', item.risk, lang)} background={riskColors.bg} color={riskColors.fg} bold />
      </View>

      <View style={styles.cardTitle}>
        <ThemedText variant="headline" color={colors.text}>
          {tri(item.product, lang)}
        </ThemedText>
        <ThemedText variant="footnote" color={colors.textAlt}>
          {rasffLabel('hazards', item.hazard, lang)} · {rasffLabel('categories', item.category, lang)}
        </ThemedText>
      </View>

      {item.findings.length ? (
        <View style={[styles.findings, { backgroundColor: colors.surfaceAlt }]}>
          {item.findings.slice(0, 4).map((f, index) => {
            const value = findingValue(f, t, lang);
            return (
              <ThemedText key={index} variant="footnote" color={colors.text}>
                <ThemedText variant="footnote" color={colors.text} style={dashStyles.semibold}>
                  {tri(f.s, lang)}
                </ThemedText>
                {value ? `: ${value}` : ''}
              </ThemedText>
            );
          })}
          {item.findings.length > 4 ? (
            <ThemedText variant="caption" color={colors.muted}>
              +{item.findings.length - 4}
            </ThemedText>
          ) : null}
        </View>
      ) : null}

      <ThemedText variant="footnote" color={colors.muted}>
        {rasffLabel('classifications', item.cls, lang)} · {t('rasffNotifier', { country: rasffLabel('countries', item.notifier, lang) })}
        {item.role === 'distribution' && item.origins.length
          ? ` · ${t('rasffOrigin', { countries: countryList(item.origins, lang) })}`
          : ''}
      </ThemedText>

      {item.measures.length ? (
        <View style={dashStyles.wrap}>
          {item.measures.map((m) => (
            <Badge key={m} label={rasffLabel('measures', m, lang)} background={colors.surfaceAlt} color={colors.textAlt} />
          ))}
        </View>
      ) : null}

      <Pressable
        onPress={() => Linking.openURL(rasffUrl(item))}
        accessibilityRole="link"
        hitSlop={spacing.sm}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <ThemedText variant="footnote" color={colors.accentInk} style={dashStyles.semibold}>
          {t('rasffOpen')}
        </ThemedText>
        <Icon name="open-outline" size={14} color={colors.accentInk} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.xl, paddingBottom: spacing.xxl * 2 },
  hero: { borderRadius: radius.lg, overflow: 'hidden', padding: spacing.lg, paddingTop: spacing.xl, gap: spacing.lg },
  titles: { gap: spacing.sm },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, minHeight: 112 },
  bar: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs, minHeight: TOUCH_TARGET },
  barFill: { width: '70%', maxWidth: 32, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  hazards: { gap: spacing.xs },
  hazard: { borderWidth: 1, borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, gap: spacing.xs, minHeight: TOUCH_TARGET },
  hazardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  trackFill: { height: 6, borderRadius: 3 },
  note: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', paddingVertical: spacing.xs },
  noteIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: radius.md, padding: spacing.md, gap: spacing.sm },
  cardTitle: { gap: 2 },
  findings: { borderRadius: radius.sm, padding: spacing.sm, gap: 2 },
  link: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start', minHeight: 32 },
  pressed: { opacity: 0.7 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md, ...fontFor('400') },
});
