import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';

import { useT } from '@/i18n';
import { usePalette } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

function icon(name: IconName) {
  const TabIcon = ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={name} color={color} size={size} />
  );
  TabIcon.displayName = `TabIcon(${name})`;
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
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabScanner'), headerShown: false, tabBarIcon: icon('scan') }} />
      <Tabs.Screen name="search" options={{ title: t('tabSearch'), tabBarIcon: icon('search') }} />
      <Tabs.Screen
        name="registry"
        options={{ title: t('tabRegistry'), headerShown: false, tabBarIcon: icon('stats-chart-outline') }}
      />
      <Tabs.Screen
        name="assistant"
        options={{ title: t('tabAssistant'), tabBarIcon: icon('chatbubble-ellipses-outline') }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: icon('person-circle-outline') }} />
    </Tabs>
  );
}
