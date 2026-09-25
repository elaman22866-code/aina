import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { motion, spacing, TOUCH_TARGET, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/**
 * Вкладки внутри экрана. Подчёркивание, а не заливка: они живут внутри страницы
 * и не должны спорить с нижними вкладками приложения.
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
  return (
    <View style={[styles.bar, { borderBottomColor: palette.border }]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            onPress={() => onChange(tab.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={styles.tab}
          >
            <ThemedText variant="callout" tone={active ? 'accent' : 'muted'} numberOfLines={1}>
              {tab.label}
            </ThemedText>
            {active ? (
              <Animated.View
                entering={FadeIn.duration(motion.fast)}
                style={[styles.underline, { backgroundColor: palette.accent }]}
              />
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sm },
  underline: { position: 'absolute', bottom: -1, left: spacing.md, right: spacing.md, height: 2, borderRadius: 2 },
});
