import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { type ColorValue, type GestureResponderEvent, StyleSheet, View } from 'react-native';
import Animated, {
  css,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { type AinaIconName, Glyph } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { useT } from '@/i18n';
import { fontFor, motion, shadows, springs, usePalette } from '@/theme';

/**
 * Значок вкладки: у выбранной он «наливается» — контур перетекает в заливку пружиной `springs.snappy`
 * (без перелёта), а под ним проявляется мягкая зелёная «таблетка». Двигается только значок: подпись
 * не прыгает, содержимое вкладок не «едет» — вкладки равны, а не вложены друг в друга.
 * С «Уменьшением движения» — короткий кроссфейд без масштаба.
 */
function icon(name: AinaIconName) {
  const TabIcon = ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => {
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
    const glyphSize = size - 2;
    return (
      <Animated.View style={[styles.pill, pill.transition, { backgroundColor: focused ? palette.accentSoft : 'transparent' }]}>
        <Animated.View style={[styles.layer, outline]}>
          <Glyph name={name} size={glyphSize} color={tint} />
        </Animated.View>
        <Animated.View style={[styles.layer, solid]}>
          <Glyph name={name} size={glyphSize} color={tint} filled knockout={palette.accentSoft} />
        </Animated.View>
      </Animated.View>
    );
  };
  TabIcon.displayName = `TabIcon(${name})`;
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
        <Glyph name="scan" size={30} color={palette.onAccent} />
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
        // Вкладки равны, поэтому не «едут» друг за другом: меняется только содержимое, кроссфейдом 120 мс.
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: motion.fast } },
        tabBarActiveTintColor: palette.accent,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: [styles.bar, { backgroundColor: palette.surface, borderTopColor: palette.border }],
        tabBarLabelStyle: styles.label,
      }}
    >
      {/* У вкладок своя пастельная шапка внутри экрана (ScreenHero), системной нет. */}
      <Tabs.Screen name="search" options={{ title: t('tabHome'), tabBarIcon: icon('home') }} />
      <Tabs.Screen name="registry" options={{ title: t('tabRegistry'), tabBarIcon: icon('registry') }} />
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
        options={{ title: t('tabAssistant'), tabBarIcon: icon('assistant') }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile'), tabBarIcon: icon('profile') }} />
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
  // Контур и заливка лежат друг на друге: переход — это смена прозрачности, раскладка не меняется.
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, ...fontFor('600') },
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
