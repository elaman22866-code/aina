import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { type ColorValue, type GestureResponderEvent, StyleSheet, View } from 'react-native';
import Animated, { css } from 'react-native-reanimated';

import { PressableScale } from '@/components/pressable-scale';
import { useT } from '@/i18n';
import { motion, shadows, usePalette } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Значок вкладки: у выбранной — закрашенный и на мягкой зелёной «таблетке», у остальных —
 * контур. Таблетка проявляется за 180 мс: вкладки переключают десятки раз в день, поэтому отклик
 * короткий, а содержимое вкладок не «едет» — они равны, а не вложены друг в друга.
 */
function icon(outline: IconName, filled: IconName) {
  const TabIcon = ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => {
    const palette = usePalette();
    return (
      <Animated.View style={[styles.pill, pill.transition, { backgroundColor: focused ? palette.accentSoft : 'transparent' }]}>
        <Ionicons name={focused ? filled : outline} color={color} size={size - 2} />
      </Animated.View>
    );
  };
  TabIcon.displayName = `TabIcon(${filled})`;
  return TabIcon;
}

/**
 * Сканер — главное действие приложения, поэтому он не одна из пяти вкладок, а круглая зелёная
 * кнопка по центру, приподнятая над панелью (как «+» в образце). Белое кольцо отделяет её
 * от содержимого экрана под панелью. Подписи нет: значок сканера узнаётся сам, а для диктора
 * есть accessibilityLabel.
 */
function ScanTabButton({
  onPress,
  selected,
  label,
}: {
  onPress?: (event: GestureResponderEvent) => void;
  selected: boolean;
  label: string;
}) {
  const palette = usePalette();
  return (
    <View style={styles.fabSlot} pointerEvents="box-none">
      <PressableScale
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        scaleTo={0.92}
        style={[styles.fab, shadows.float, { backgroundColor: palette.accent, borderColor: palette.surface }]}
      >
        <Ionicons name="scan" size={28} color={palette.onAccent} />
      </PressableScale>
    </View>
  );
}

export default function TabsLayout() {
  const t = useT();
  const palette = usePalette();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: [styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border }],
        tabBarLabelStyle: styles.label,
      }}
    >
      {/* У вкладок своя пастельная шапка внутри экрана (ScreenHero), системной нет. */}
      <Tabs.Screen name="search" options={{ title: t('tabHome'), tabBarIcon: icon('home-outline', 'home') }} />
      <Tabs.Screen name="registry" options={{ title: t('tabRegistry'), tabBarIcon: icon('stats-chart-outline', 'stats-chart') }} />
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabScanner'),
          tabBarButton: (props) => (
            <ScanTabButton
              onPress={(event) => props.onPress?.(event)}
              selected={!!props.accessibilityState?.selected}
              label={t('tabScanner')}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="assistant"
        options={{ title: t('tabAssistant'), tabBarIcon: icon('chatbubble-ellipses-outline', 'chatbubble-ellipses') }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: icon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}

const pill = css.create({
  transition: {
    transitionProperty: 'backgroundColor',
    transitionDuration: motion.base - 20,
    transitionTimingFunction: motion.cssEasing,
  },
});

const FAB = 62;

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, overflow: 'visible' },
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '600', fontSize: 11 },
  fabSlot: { flex: 1, alignItems: 'center', overflow: 'visible' },
  // Кнопка поднята на треть над панелью: её видно сразу, но она не закрывает содержимое экрана.
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    borderWidth: 4,
    marginTop: -FAB / 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
