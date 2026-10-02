import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { type ColorValue, StyleSheet } from 'react-native';
import Animated, { css } from 'react-native-reanimated';

import { useT } from '@/i18n';
import { motion, usePalette } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Значок вкладки: у выбранной — закрашенный и на мягкой «таблетке» фирменного цвета, у остальных —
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

export default function TabsLayout() {
  const t = useT();
  const palette = usePalette();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.border },
        tabBarLabelStyle: styles.label,
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabScanner'), headerShown: false, tabBarIcon: icon('scan-outline', 'scan') }} />
      {/* У «Поиска», «Ассистента» и «Профиля» своя градиентная шапка внутри экрана (ScreenHero). */}
      <Tabs.Screen name="search" options={{ title: t('tabSearch'), headerShown: false, tabBarIcon: icon('search-outline', 'search') }} />
      <Tabs.Screen
        name="registry"
        options={{ title: t('tabRegistry'), headerShown: false, tabBarIcon: icon('stats-chart-outline', 'stats-chart') }}
      />
      <Tabs.Screen
        name="assistant"
        options={{
          title: t('tabAssistant'),
          headerShown: false,
          tabBarIcon: icon('chatbubble-ellipses-outline', 'chatbubble-ellipses'),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: t('tabProfile'), headerShown: false, tabBarIcon: icon('person-circle-outline', 'person-circle') }}
      />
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

const styles = StyleSheet.create({
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '600', fontSize: 11 },
});
