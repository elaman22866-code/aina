import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { type ColorValue, type GestureResponderEvent, StyleSheet, View } from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScanGlyph } from '@/components/color-icons';
import { BrandGradient } from '@/components/gradient';
import { type AinaIconName, Glyph } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { useT } from '@/i18n';
import { fontFor, motion, shadows, springs, usePalette } from '@/theme';

/**
 * Значок вкладки: у выбранной контур перетекает в заливку пружиной `springs.snappy` (без перелёта).
 * Двигается только значок: подпись не прыгает, содержимое вкладок не «едет» — вкладки равны.
 * С «Уменьшением движения» — короткий кроссфейд без масштаба.
 */
function icon(name: AinaIconName) {
  const TabIcon = ({ color, focused }: { color: ColorValue; size: number; focused: boolean }) => {
    const palette = usePalette();
    const reduced = useReducedMotion();
    const fill = useSharedValue(focused ? 1 : 0);
    useEffect(() => {
      fill.set(
        reduced
          ? withTiming(focused ? 1 : 0, { duration: motion.fast })
          : withSpring(focused ? 1 : 0, { ...springs.snappy, reduceMotion: ReduceMotion.Never }),
      );
    }, [focused, reduced, fill]);
    const outline = useAnimatedStyle(() => ({ opacity: 1 - fill.get() }));
    const solid = useAnimatedStyle(() => ({
      opacity: fill.get(),
      transform: [{ scale: reduced ? 1 : 0.86 + 0.14 * fill.get() }],
    }));
    const tint = String(color);
    return (
      <View style={styles.icon}>
        <Animated.View style={[styles.layer, outline]}>
          <Glyph name={name} size={25} color={tint} />
        </Animated.View>
        <Animated.View style={[styles.layer, solid]}>
          <Glyph name={name} size={25} color={tint} filled knockout={palette.surface} />
        </Animated.View>
      </View>
    );
  };
  TabIcon.displayName = `TabIcon(${name})`;
  return TabIcon;
}

/**
 * Сканер — главное действие приложения, поэтому он не одна из пяти вкладок, а круглая зелёная
 * кнопка по центру, приподнятая над панелью. Белое кольцо отделяет её от содержимого экрана.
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
        style={[styles.fab, shadows.float, { backgroundColor: palette.buttonTo, borderColor: palette.surface }]}
      >
        <BrandGradient radius={(FAB - RING * 2) / 2} />
        <ScanGlyph size={32} color={palette.onButton} />
      </PressableScale>
    </View>
  );
}

export default function TabsLayout() {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Свой фон вместо светлого по умолчанию: в тёмной теме он вспыхивал до первого кадра вкладки.
        sceneStyle: { backgroundColor: palette.background },
        // Вкладки равны, поэтому не «едут» друг за другом: меняется только содержимое, кроссфейдом 120 мс.
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: motion.fast } },
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: [styles.bar, { height: BAR + insets.bottom, backgroundColor: palette.surface, borderTopColor: palette.border }],
        tabBarLabelStyle: styles.label,
        // Без боковых полей «Уведомления» помещаются целиком и на узком телефоне.
        tabBarItemStyle: styles.item,
      }}
    >
      {/* Реестр и ИИ-помощник открываются плитками «Главной» поверх вкладок: внизу не больше пяти пунктов. */}
      <Tabs.Screen name="index" options={{ title: t('tabHome'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="history" options={{ title: t('tabHistory'), tabBarIcon: icon('history') }} />
      <Tabs.Screen
        name="scanner"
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
      <Tabs.Screen name="alerts" options={{ title: t('tabAlerts'), tabBarIcon: icon('bell') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: icon('person') }} />
    </Tabs>
  );
}

const BAR = 58;
const FAB = 66;
const RING = 4;

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, overflow: 'visible' },
  icon: { width: 30, height: 28 },
  // Контур и заливка лежат друг на друге: переход — это смена прозрачности, раскладка не меняется.
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  item: { paddingHorizontal: 0 },
  label: { fontSize: 10, ...fontFor('600') },
  fabSlot: { flex: 1, alignItems: 'center', overflow: 'visible' },
  // Кнопка поднята на треть над панелью: её видно сразу, но она не закрывает содержимое экрана.
  fab: {
    width: FAB,
    height: FAB,
    borderRadius: FAB / 2,
    borderWidth: RING,
    marginTop: -FAB / 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
