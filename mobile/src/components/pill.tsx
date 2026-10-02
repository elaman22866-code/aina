import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { radius, spacing, type Tint, usePalette, useTints } from '@/theme';

import { ThemedText } from './themed-text';
import type { IconName } from './ui';

/**
 * Короткая подпись-«таблетка»: «Халал», «Продаётся в Казахстане», «Из каталога».
 * С `tint` — в цвете раздела и со значком: так отметки на карточке видно сразу.
 */
export function Pill({
  label,
  fill,
  onFill,
  icon,
  tint,
  style,
}: {
  label: string;
  fill?: string;
  onFill?: string;
  icon?: IconName;
  tint?: Tint;
  style?: ViewStyle;
}) {
  const palette = usePalette();
  const tints = useTints();
  const background = tint ? tints[tint].soft : (fill ?? palette.surfaceAlt);
  const ink = tint ? tints[tint].ink : (onFill ?? palette.text);
  return (
    <View style={[styles.pill, { backgroundColor: background, borderColor: tint ? background : (fill ?? palette.border) }, style]}>
      {icon ? <Ionicons name={icon} size={14} color={ink} accessibilityElementsHidden importantForAccessibility="no" /> : null}
      <ThemedText variant="footnote" color={ink} numberOfLines={1} style={tint && styles.tinted}>
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    alignSelf: 'flex-start',
  },
  tinted: { fontWeight: '600' },
});
