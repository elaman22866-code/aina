import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radius, spacing, usePalette } from '@/theme';

/** Список-переключатель: нажатие включает или выключает отметку (аллергии, питание, «чего избегать»). */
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
        return (
          <Pressable
            key={code}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active }}
            accessibilityLabel={label(code)}
            onPress={() => onToggle(code)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? palette.accent : palette.surface,
                borderColor: active ? palette.accent : palette.border,
              },
            ]}
          >
            <Text style={[styles.label, { color: active ? palette.onAccent : palette.text }]}>{label(code)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 44,
    maxWidth: '100%',
    justifyContent: 'center',
  },
  // Длинная подпись («Ели грибы, особенно собранные самостоятельно») переносится, а не вылезает за экран.
  label: { fontSize: 15, flexShrink: 1 },
});
