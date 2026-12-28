import { memo, useMemo, useRef, useState } from 'react';
import { type GestureResponderEvent, type HostInstance, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import type { Lang } from '@/constants';
import {
  countryCounts,
  countryFocus,
  label,
  MAP_BINS,
  mapBin,
  producerName,
  REGISTRY,
  type RegistryRecord,
} from '@/lib/registry';
import { countryAt, WORLD_MAP } from '@/lib/world-map';
import { mixColors, radius, spacing, TOUCH_TARGET } from '@/theme';

import { DashButton, dashStyles, Num, Panel } from './parts';
import { useDash } from './use-dash';

/** Сколько стран показывать до кнопки «Показать все страны». */
const TOP_COUNTRIES = 7;

/** Название страны без записей — на языке интерфейса, если движок умеет, иначе из карты (по-английски). */
function countryTitle(iso: string, fallback: string, lang: Lang): string {
  try {
    const names = new Intl.DisplayNames([lang], { type: 'region' });
    return names.of(iso) ?? fallback;
  } catch {
    return fallback;
  }
}

// Контур перерисовывается, только когда сменилась его заливка.
const CountryShape = memo(function CountryShape({ d, fill, stroke }: { d: string; fill: string; stroke: string }) {
  return <Path d={d} fill={fill} stroke={stroke} strokeWidth={0.5} />;
});

/**
 * География нарушений: страны производителей залиты по числу записей (пять ступеней),
 * нажатие на страну включает или снимает фильтр. Карта учитывает все фильтры, кроме страны.
 */
export const MapPanel = memo(function MapPanel({
  rows,
  selected,
  onToggle,
  onMessage,
}: {
  rows: RegistryRecord[];
  selected: number | null;
  onToggle: (country: number) => void;
  onMessage: (text: string) => void;
}) {
  const { t, tc, fmt, lang, colors } = useDash();
  const [width, setWidth] = useState(0);
  const [allCountries, setAllCountries] = useState(false);

  const counts = useMemo(() => countryCounts(rows), [rows]);
  const byIso = useMemo(() => {
    const map = new Map<string, { id: number; count: number }>();
    for (const [id, count] of counts) {
      const iso = REGISTRY.iso[id];
      if (iso) map.set(iso, { id, count });
    }
    return map;
  }, [counts]);
  const binColors = useMemo(
    () => MAP_BINS.map((_, i) => mixColors(colors.mapHigh, colors.mapLow, i / (MAP_BINS.length - 1))),
    [colors],
  );
  const focusId = selected ?? counts[0]?.[0] ?? null;
  const focus = useMemo(() => (focusId == null ? null : countryFocus(rows, focusId)), [rows, focusId]);

  const pressCountry = (iso: string) => {
    const hit = byIso.get(iso);
    if (hit) {
      onToggle(hit.id);
      return;
    }
    const name = WORLD_MAP.countries.find(([code]) => code === iso)?.[1] ?? iso;
    onMessage(t('registryMapNoData', { name: countryTitle(iso, name, lang) }));
  };

  // Своей прокрутки у списка нет: внутри прокрутки экрана палец в ней застревал. Выбранная страна видна
  // всегда, даже если в первые семь не входит.
  const listed = allCountries ? counts : counts.filter(([id], i) => i < TOP_COUNTRIES || id === selected);

  // Нажатие ловит вся карта; страну под пальцем находим по координатам (см. countryAt).
  const mapRef = useRef<HostInstance>(null);
  const pressMap = (event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    mapRef.current?.measure((_x, _y, w, h, left, top) => {
      if (!w || !h) return;
      const iso = countryAt(((pageX - left) / w) * WORLD_MAP.width, ((pageY - top) / h) * WORLD_MAP.height);
      if (iso) pressCountry(iso);
    });
  };

  const selectedIso = selected == null ? null : REGISTRY.iso[selected];
  const selectedPath = selectedIso ? WORLD_MAP.countries.find(([code]) => code === selectedIso)?.[2] : undefined;
  const height = (width * WORLD_MAP.height) / WORLD_MAP.width;

  return (
    <Panel
      title={t('registryMapTitle')}
      lead={t('registryMapLead', { countries: tc('registryCountriesCount', counts.length) })}
      mark={colors.categories[8]}
    >
      <View
        style={[styles.mapBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.line }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 2 * spacing.sm - 2)}
      >
        {width > 0 ? (
          <Pressable
            ref={mapRef}
            onPress={pressMap}
            accessibilityLabel={t('registryMapA11y')}
            style={{ width, height }}
          >
            <Svg width={width} height={height} viewBox={`0 0 ${WORLD_MAP.width} ${WORLD_MAP.height}`}>
              {WORLD_MAP.countries.map(([iso, , d]) => {
                const hit = byIso.get(iso);
                return (
                  <CountryShape
                    key={iso}
                    d={d}
                    fill={hit ? binColors[mapBin(hit.count)] : colors.mapEmpty}
                    stroke={colors.surface}
                  />
                );
              })}
              {/* Выбранную страну обводим поверх соседей, иначе их контуры перекрывают обводку. */}
              {selectedPath ? <Path d={selectedPath} fill="none" stroke={colors.gold} strokeWidth={2} /> : null}
            </Svg>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.legend}>
        {MAP_BINS.map(([lo, hi], i) => (
          <LegendItem key={lo} color={binColors[i]} text={hi === Infinity ? `${lo}+` : `${lo}–${hi}`} />
        ))}
        <LegendItem color={colors.mapEmpty} text={t('registryMapNone')} />
      </View>

      {focus ? (
        <View style={styles.block}>
          <ThemedText variant="caption" color={colors.muted} style={dashStyles.upper}>
            {selected != null ? t('registryMapSelected') : t('registryMapLeader')}
          </ThemedText>
          <ThemedText variant="title3" color={colors.text}>
            {label('countries', focus.id, lang)}
          </ThemedText>
          <ThemedText variant="footnote" color={colors.textAlt}>
            {tc('registryRecordsCount', focus.records)} · {tc('registryProducersCount', focus.producers)}
            {focus.dangerous ? <Text style={{ color: colors.danger }}> · {tc('registryDangerousCount', focus.dangerous)}</Text> : null}
          </ThemedText>
        </View>
      ) : null}

      {focus ? (
        <View style={styles.block}>
          <ThemedText variant="caption" color={colors.muted} style={dashStyles.upper}>
            {t('registryMapFrequent')}
          </ThemedText>
          {focus.top.length ? (
            focus.top.map(([producer, n]) => (
              <View key={producer} style={styles.line}>
                <ThemedText variant="footnote" color={colors.text} numberOfLines={1} style={dashStyles.flex}>
                  {producerName(producer)}
                </ThemedText>
                <Num>{fmt(n)}</Num>
              </View>
            ))
          ) : (
            <ThemedText variant="footnote" color={colors.muted}>
              —
            </ThemedText>
          )}
        </View>
      ) : null}

      <View style={styles.block}>
        <ThemedText variant="caption" color={colors.muted} style={dashStyles.upper}>
          {t('registryMapList')}
        </ThemedText>
        {listed.map(([id, n]) => {
          const active = id === selected;
          return (
            <Pressable
              key={id}
              onPress={() => onToggle(id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.country,
                active && { backgroundColor: colors.accentSoft },
                pressed && { backgroundColor: colors.surfaceAlt },
              ]}
            >
              <ThemedText
                variant="footnote"
                color={active ? colors.accentInk : colors.text}
                style={[dashStyles.flex, active && dashStyles.semibold]}
                numberOfLines={1}
              >
                {label('countries', id, lang)}
              </ThemedText>
              <Num color={active ? colors.accentInk : undefined}>{fmt(n)}</Num>
            </Pressable>
          );
        })}
        {counts.length > TOP_COUNTRIES ? (
          <DashButton
            title={allCountries ? t('registryCountriesLess') : t('registryCountriesAll', { count: counts.length })}
            onPress={() => setAllCountries((v) => !v)}
          />
        ) : null}
      </View>
    </Panel>
  );
});

function LegendItem({ color, text }: { color: string; text: string }) {
  const { colors } = useDash();
  return (
    <View style={dashStyles.row}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <ThemedText variant="caption" color={colors.textAlt}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  mapBox: { borderWidth: 1, borderRadius: radius.md, padding: spacing.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, rowGap: spacing.xs },
  swatch: { width: 18, height: 10, borderRadius: 2 },
  block: { gap: spacing.xs },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  list: { maxHeight: 300 },
  country: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: TOUCH_TARGET - 8,
    paddingHorizontal: spacing.sm,
    borderRadius: 4,
  },
});
