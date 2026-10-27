import { StyleSheet, View } from 'react-native';
import Animated, { css } from 'react-native-reanimated';

import { motion, radius, spacing, usePalette } from '@/theme';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

/**
 * Список-переключатель: нажатие включает или выключает отметку (аллергии, питание, «чего избегать»).
 *
 * Отклик — лёгкое «проседание» на касании (PressableScale) и смена заливки за 120 мс. Выбранный чип
 * отмечен ещё и галочкой: цвет не единственный носитель «выбрано» — его видно и в чёрно-белом режиме.
 */
export function Chips<T extends string>({
  codes,
  selected,
  label,
  onToggle,
}: {
  codes: readonly T[];
  selected: T[];
  label: (code: T) => string;
  onToggle: (code: T) => void;
}) {
  const palette = usePalette();
  return (
    <View style={styles.chips}>
      {codes.map((code) => {
        const active = selected.includes(code);
        const ink = active ? palette.onAccent : palette.text;
        return (
          <PressableScale
            key={code}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active }}
            accessibilityLabel={label(code)}
            onPress={() => onToggle(code)}
            scaleTo={0.96}
            style={styles.hit}
          >
            <Animated.View
              style={[
                styles.chip,
                fill.transition,
                {
                  backgroundColor: active ? palette.accent : palette.surface,
                  borderColor: active ? palette.accent : palette.border,
                },
              ]}
            >
              {active ? <Icon name="check" size={16} color={ink} /> : null}
              <ThemedText variant="subhead" color={ink} style={styles.label}>
                {label(code)}
              </ThemedText>
            </Animated.View>
          </PressableScale>
        );
      })}
    </View>
  );
}

// css.create: у StyleSheet.create нет типов CSS-переходов Reanimated.
const fill = css.create({
  transition: {
    transitionProperty: ['backgroundColor', 'borderColor'],
    transitionDuration: motion.fast,
    transitionTimingFunction: motion.cssEasing,
  },
});

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hit: { maxWidth: '100%' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 44,
  },
  // Длинная подпись («Ели грибы, особенно собранные самостоятельно») переносится, а не вылезает за экран.
  label: { flexShrink: 1 },
});
