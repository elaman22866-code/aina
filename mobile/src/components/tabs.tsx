import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { fontFor, motion, radius, shadows, spacing, springs, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/**
 * Подложка выбранного пункта, которая переезжает к нему, а не прыгает: пружина `springs.calm` (без перелёта),
 * видно, откуда и куда переключились. Ширины пунктов меряются один раз, анимируются только сдвиг и ширина
 * самой подложки — она абсолютная и без детей, соседей не двигает. Первый раз встаёт на место сразу:
 * ехать неоткуда. С «Уменьшением движения» — короткое перемещение без пружины.
 */
export function useSlidingIndicator<T extends string>(value: T) {
  const reduced = useReducedMotion();
  const [layouts, setLayouts] = useState<Partial<Record<T, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useSharedValue(false);

  useEffect(() => {
    const layout = layouts[value];
    if (!layout) return;
    if (!placed.get()) {
      x.set(layout.x);
      width.set(layout.width);
      placed.set(true);
      return;
    }
    if (reduced) {
      const config = { duration: motion.fast };
      x.set(withTiming(layout.x, config));
      width.set(withTiming(layout.width, config));
      return;
    }
    x.set(withSpring(layout.x, springs.calm));
    width.set(withSpring(layout.width, springs.calm));
  }, [layouts, value, x, width, placed, reduced]);

  const indicator = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }));

  const measure = (item: T) => (event: LayoutChangeEvent) => {
    const { x: left, width: w } = event.nativeEvent.layout;
    setLayouts((prev) => (prev[item]?.x === left && prev[item]?.width === w ? prev : { ...prev, [item]: { x: left, width: w } }));
  };

  return { indicator, measure };
}

/**
 * Вкладки внутри экрана — белая дорожка-«таблетка», выбранная вкладка залита фирменным зелёным,
 * как переключатель Day / Week в образце.
 *
 * Зелёная таблетка переезжает к выбранной вкладке (`useSlidingIndicator`). Лёгкий щелчок вибрацией —
 * в момент нажатия, вместе с началом движения.
 */
export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const palette = usePalette();
  const { indicator, measure } = useSlidingIndicator(value);

  return (
    <View
      style={[styles.bar, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
      accessibilityRole="tablist"
    >
      <Animated.View style={[styles.indicator, { backgroundColor: palette.accent }, indicator]} />
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            onLayout={measure(tab.value)}
            onPress={() => {
              if (active) return;
              Haptics.selectionAsync().catch(() => {});
              onChange(tab.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={styles.tab}
          >
            <ThemedText
              variant="subhead"
              color={active ? palette.onAccent : palette.muted}
              style={styles.label}
              numberOfLines={1}
            >
              {tab.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const PADDING = 4;

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    padding: PADDING,
  },
  tab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  label: { ...fontFor('700') },
  // Таблетка отсчитывается от левого края дорожки: x вкладки уже включает внутренний отступ.
  indicator: { position: 'absolute', top: PADDING, bottom: PADDING, left: 0, borderRadius: radius.pill },
});
