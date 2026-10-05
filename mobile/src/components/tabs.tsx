import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion, radius, shadows, spacing, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/**
 * Вкладки внутри экрана — белая дорожка-«таблетка», выбранная вкладка залита фирменным зелёным,
 * как переключатель Day / Week в образце.
 *
 * Зелёная таблетка переезжает к выбранной вкладке (220 мс, «туда-обратно» — она движется по экрану,
 * а не появляется): видно, откуда и куда переключились. Ширины вкладок меряются один раз,
 * анимируются только сдвиг и ширина самой таблетки — она абсолютная и без детей, соседей не двигает.
 * Лёгкий щелчок вибрацией — в момент нажатия, вместе с началом движения.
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
  const [layouts, setLayouts] = useState<Partial<Record<T, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useSharedValue(false);

  useEffect(() => {
    const layout = layouts[value];
    if (!layout) return;
    // Первый раз таблетка встаёт на место сразу: ехать неоткуда.
    if (!placed.get()) {
      x.set(layout.x);
      width.set(layout.width);
      placed.set(true);
      return;
    }
    const config = { duration: motion.base + 20, easing: motion.easingMove };
    x.set(withTiming(layout.x, config));
    width.set(withTiming(layout.width, config));
  }, [layouts, value, x, width, placed]);

  const indicator = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }));

  const measure = (tab: T) => (event: LayoutChangeEvent) => {
    const { x: left, width: w } = event.nativeEvent.layout;
    setLayouts((prev) => (prev[tab]?.x === left && prev[tab]?.width === w ? prev : { ...prev, [tab]: { x: left, width: w } }));
  };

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
  label: { fontWeight: '700' },
  // Таблетка отсчитывается от левого края дорожки: x вкладки уже включает внутренний отступ.
  indicator: { position: 'absolute', top: PADDING, bottom: PADDING, left: 0, borderRadius: radius.pill },
});
