import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/**
 * Вкладки внутри экрана. Подчёркивание, а не заливка: они живут внутри страницы
 * и не должны спорить с нижними вкладками приложения.
 *
 * Полоска переезжает к выбранной вкладке (220 мс, «туда-обратно» — она движется по экрану,
 * а не появляется): видно, откуда и куда переключились. Ширины вкладок меряются один раз,
 * анимируются только сдвиг и ширина самой полоски — у неё нет детей, соседей она не двигает.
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
    const inset = spacing.md;
    // Первый раз полоска встаёт на место сразу: ехать неоткуда.
    if (!placed.get()) {
      x.set(layout.x + inset);
      width.set(layout.width - inset * 2);
      placed.set(true);
      return;
    }
    const config = { duration: motion.base + 20, easing: motion.easingMove };
    x.set(withTiming(layout.x + inset, config));
    width.set(withTiming(layout.width - inset * 2, config));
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
    <View style={[styles.bar, { borderBottomColor: palette.border }]} accessibilityRole="tablist">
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
            <ThemedText variant="callout" tone={active ? 'accent' : 'muted'} style={active && styles.active} numberOfLines={1}>
              {tab.label}
            </ThemedText>
          </Pressable>
        );
      })}
      <Animated.View style={[styles.underline, { backgroundColor: palette.accent }, indicator]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm },
  active: { fontWeight: '600' },
  underline: { position: 'absolute', bottom: -1, left: 0, height: 3, borderRadius: 2 },
});
