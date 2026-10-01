// Детали дашборда реестра, общие для всех панелей: панель с заголовком, кнопки, переключатель,
// отметки, таблица с прокруткой вбок и короткое всплывающее сообщение.

import { type ReactNode, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  type LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { fonts, mixColors, motion, radius, REGISTRY_HERO, shadows, spacing, TOUCH_TARGET } from '@/theme';

import { useDash } from './use-dash';

/** Уникальный id для градиента SVG: в браузере все id на странице общие. */
export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/**
 * Размер слоя на всю площадь родителя (`fillLayer`). SVG получает этот размер числами:
 * «100%» у абсолютного SVG на iOS считается без отступов родителя и не пересчитывается,
 * когда родитель растёт, а в браузере без размеров SVG рисуется 300 × 150.
 */
export function useFillSize() {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
  }, []);
  return [size, onLayout] as const;
}

/** Вертикальный градиент на всю площадь родителя: `from` сверху переходит в `to` к доле высоты `stop`. */
export function VerticalGradient({ from, to, stop = 1 }: { from: string; to: string; stop?: number }) {
  const id = useSvgId('fill');
  const [{ width, height }, onLayout] = useFillSize();
  return (
    <View style={dashStyles.fillLayer} onLayout={onLayout}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={from} />
              <Stop offset={stop} stopColor={to} />
            </LinearGradient>
          </Defs>
          <Rect width={width} height={height} fill={`url(#${id})`} />
        </Svg>
      ) : null}
    </View>
  );
}

/** Панель: квадратик цвета раздела, заголовок, пояснение, справа — кнопки или легенда. */
export function Panel({
  title,
  lead,
  mark,
  tools,
  children,
  onLayout,
}: {
  title: string;
  lead?: string;
  mark?: string;
  tools?: ReactNode;
  children: ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
}) {
  const { colors } = useDash();
  return (
    <View
      onLayout={onLayout}
      style={[styles.panel, shadows.card, { backgroundColor: colors.surface, borderColor: colors.line }]}
    >
      <View style={styles.panelHead}>
        <View style={styles.panelTitle}>
          <View style={[styles.mark, { backgroundColor: mark ?? colors.accent }]} />
          <ThemedText variant="headline" color={colors.text} style={styles.flex} accessibilityRole="header">
            {title}
          </ThemedText>
        </View>
        {lead ? (
          <ThemedText variant="footnote" color={colors.muted}>
            {lead}
          </ThemedText>
        ) : null}
        {tools ? <View style={styles.tools}>{tools}</View> : null}
      </View>
      {children}
    </View>
  );
}

/** Кнопка дашборда. `primary` — золотая, как главная кнопка выгрузки в исходном дашборде. */
export function DashButton({
  title,
  onPress,
  primary,
  disabled,
  busy,
}: {
  title: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const { colors } = useDash();
  const fg = primary ? REGISTRY_HERO.onGold : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      style={({ pressed }) => [
        styles.button,
        primary
          ? { backgroundColor: colors.gold, borderColor: colors.gold }
          : { backgroundColor: colors.surfaceAlt, borderColor: colors.lineStrong },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={fg} /> : null}
      <ThemedText variant="footnote" color={fg} style={primary ? styles.heavy : styles.semibold}>
        {title}
      </ThemedText>
    </Pressable>
  );
}

/** Переключатель из нескольких кнопок. `onHero` — для шапки: полупрозрачный, выбранное золотое. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  onHero,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  onHero?: boolean;
}) {
  const { colors } = useDash();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.segmented,
        onHero
          ? { backgroundColor: REGISTRY_HERO.segment, borderColor: REGISTRY_HERO.segmentBorder }
          : { backgroundColor: colors.surface, borderColor: colors.lineStrong },
      ]}
    >
      {options.map((option) => {
        const active = option.value === value;
        const background = active ? (onHero ? colors.gold : colors.accentSoft) : 'transparent';
        const color = active
          ? onHero
            ? REGISTRY_HERO.onGold
            : colors.accentInk
          : onHero
            ? REGISTRY_HERO.text
            : colors.textAlt;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, { backgroundColor: background }]}
          >
            <ThemedText variant="footnote" color={color} style={active && styles.semibold} numberOfLines={1}>
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Маленькая отметка: «повторно», вид нарушения с цветной точкой. */
export function Badge({ label, background, color, dot, bold }: { label: string; background: string; color: string; dot?: string; bold?: boolean }) {
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      {dot ? <View style={[styles.badgeDot, { backgroundColor: dot }]} /> : null}
      <ThemedText variant="caption" color={color} style={bold && styles.semibold}>
        {label}
      </ThemedText>
    </View>
  );
}

/** Изменение к 2025 году: рост — красным (нарушений больше), снижение — зелёным. */
export function DeltaBadge({ change, text, onLongPress }: { change: number; text: string; onLongPress?: () => void }) {
  const { colors } = useDash();
  const up = change > 0;
  return (
    <Pressable onLongPress={onLongPress} disabled={!onLongPress} style={[styles.delta, { backgroundColor: up ? colors.dangerSoft : colors.goodSoft }]}>
      <ThemedText variant="caption" color={up ? colors.danger : colors.good} style={[styles.mono, styles.semibold]}>
        {text}
      </ThemedText>
    </Pressable>
  );
}

/** «+12» или «−8» — знак минуса типографский, как в исходном дашборде. */
export function signedPercent(change: number): string {
  return `${change > 0 ? '+' : '−'}${Math.abs(change * 100).toFixed(0)}`;
}

/** Число моноширинным шрифтом: разряды в столбце стоят друг под другом. */
export function Num({ children, color, bold, faint }: { children: ReactNode; color?: string; bold?: boolean; faint?: boolean }) {
  const { colors } = useDash();
  return (
    <ThemedText
      variant="footnote"
      color={faint ? colors.lineStrong : (color ?? colors.text)}
      style={[styles.mono, styles.right, bold && styles.heavy]}
    >
      {children}
    </ThemedText>
  );
}

export function EmptyNote({ text }: { text: string }) {
  const { colors } = useDash();
  return (
    <ThemedText variant="footnote" color={colors.muted} style={styles.empty}>
      {text}
    </ThemedText>
  );
}

export type Column<T> = {
  key: string;
  title: string;
  width: number;
  numeric?: boolean;
  sortable?: boolean;
  render: (row: T) => ReactNode;
};

/**
 * Таблица шире экрана — прокручивается вбок, как в исходном дашборде на телефоне.
 * Нажатие на заголовок сортирует, на строку — `onRowPress`.
 */
export function DataTable<T>({
  columns,
  rows,
  rowKey,
  sort,
  onSort,
  onRowPress,
  empty,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  sort?: { key: string; dir: 1 | -1 };
  onSort?: (key: string) => void;
  onRowPress?: (row: T) => void;
  empty: string;
}) {
  const { t, colors } = useDash();
  const headBackground = useMemo(() => mixColors(colors.accent, colors.surface, 0.1), [colors]);
  const width = columns.reduce((sum, c) => sum + c.width, 0);

  const header = (
    <View style={[styles.row, { backgroundColor: headBackground, borderBottomColor: colors.line }]}>
      {columns.map((c) => {
        const active = sort?.key === c.key;
        const title = (
          <ThemedText
            variant="caption"
            color={active ? colors.text : colors.muted}
            style={[styles.th, c.numeric && styles.right]}
            numberOfLines={2}
          >
            {c.title}
            {active ? <Text style={{ color: colors.accent }}>{sort!.dir > 0 ? ' ↑' : ' ↓'}</Text> : null}
          </ThemedText>
        );
        return c.sortable && onSort ? (
          <Pressable
            key={c.key}
            onPress={() => onSort(c.key)}
            accessibilityRole="button"
            accessibilityLabel={t('registrySortBy', { column: c.title })}
            style={[styles.cell, { width: c.width }]}
          >
            {title}
          </Pressable>
        ) : (
          <View key={c.key} style={[styles.cell, { width: c.width }]}>
            {title}
          </View>
        );
      })}
    </View>
  );

  return (
    <View style={[styles.table, { borderColor: colors.line }]}>
      <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator>
        <View style={{ width }}>
          {header}
          {rows.map((row) => {
            const cells = columns.map((c) => (
              <View key={c.key} style={[styles.cell, { width: c.width }, c.numeric && styles.cellRight]}>
                {c.render(row)}
              </View>
            ));
            return onRowPress ? (
              <Pressable
                key={rowKey(row)}
                onPress={() => onRowPress(row)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.row,
                  { borderBottomColor: colors.line },
                  pressed && { backgroundColor: colors.surfaceAlt },
                ]}
              >
                {cells}
              </Pressable>
            ) : (
              <View key={rowKey(row)} style={[styles.row, { borderBottomColor: colors.line }]}>
                {cells}
              </View>
            );
          })}
        </View>
      </ScrollView>
      {rows.length ? null : <EmptyNote text={empty} />}
    </View>
  );
}

/** Короткое сообщение внизу экрана; само исчезает. */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string) => {
    setMessage(text);
    AccessibilityInfo.announceForAccessibility(text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 2600);
  }, []);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return [message, show] as const;
}

export function Toast({ message }: { message: string | null }) {
  const { colors } = useDash();
  if (!message) return null;
  return (
    <Animated.View
      entering={FadeIn.duration(motion.fast)}
      exiting={FadeOut.duration(motion.fast)}
      style={styles.toastLayer}
    >
      <View style={[styles.toast, shadows.sheet, { backgroundColor: colors.text }]}>
        <ThemedText variant="footnote" color={colors.background} style={styles.center}>
          {message}
        </ThemedText>
      </View>
    </Animated.View>
  );
}

export const dashStyles = StyleSheet.create({
  /** Слой под содержимым на всю площадь родителя, вместе с его отступами; нажатия пропускает. */
  fillLayer: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  flex: { flex: 1 },
  mono: { fontFamily: fonts.mono, fontVariant: ['tabular-nums'] },
  semibold: { fontWeight: '600' },
  heavy: { fontWeight: '700' },
  upper: { textTransform: 'uppercase', letterSpacing: 0.8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mono: dashStyles.mono,
  semibold: dashStyles.semibold,
  heavy: dashStyles.heavy,
  right: { textAlign: 'right' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  panel: { borderWidth: 1, borderRadius: radius.md, padding: spacing.lg, gap: spacing.md },
  panelHead: { gap: spacing.xs },
  panelTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  mark: { width: 10, height: 10, borderRadius: 3 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  button: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  segmented: { flexDirection: 'row', alignSelf: 'flex-start', borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  segment: { minHeight: 36, justifyContent: 'center', paddingHorizontal: spacing.md },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: 4 },
  badgeDot: { width: 8, height: 8, borderRadius: 4 },
  delta: { alignSelf: 'flex-start', paddingHorizontal: spacing.sm, borderRadius: 4 },
  empty: { padding: spacing.xl, textAlign: 'center' },
  table: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  row: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, minHeight: TOUCH_TARGET - 8 },
  cell: { paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, justifyContent: 'center' },
  cellRight: { alignItems: 'flex-end' },
  th: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  toastLayer: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    bottom: spacing.lg,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  toast: { maxWidth: 420, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.sm },
  center: { textAlign: 'center' },
});
