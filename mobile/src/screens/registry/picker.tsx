import { Ionicons } from '@expo/vector-icons';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { radius, shadows, spacing, TOUCH_TARGET } from '@/theme';

import { dashStyles } from './parts';
import { useDash } from './use-dash';

export type PickerOption<V> = { value: V; label: string };

/**
 * Выбор значения фильтра — лист снизу со списком. Заменяет выпадающие списки исходного
 * дашборда: на телефоне по такому списку проще попасть пальцем. Первый пункт — «Все …».
 */
export function FilterPicker<V extends string | number | null>({
  visible,
  title,
  options,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: PickerOption<V>[];
  value: V;
  onSelect: (value: V) => void;
  onClose: () => void;
}) {
  const { t, colors } = useDash();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={t('close')} accessibilityRole="button" />
      <View
        style={[
          styles.sheet,
          shadows.sheet,
          { backgroundColor: colors.surface, paddingBottom: insets.bottom + spacing.sm },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: colors.lineStrong }]} />
        <View style={styles.head}>
          <ThemedText variant="headline" color={colors.text} style={dashStyles.flex}>
            {title}
          </ThemedText>
          <Pressable onPress={onClose} hitSlop={spacing.sm} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Ionicons name="close" size={24} color={colors.muted} />
          </Pressable>
        </View>
        <FlatList
          data={options}
          keyExtractor={(o) => String(o.value)}
          renderItem={({ item }) => {
            const active = item.value === value;
            return (
              <Pressable
                onPress={() => onSelect(item.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.option,
                  { borderBottomColor: colors.line },
                  active && { backgroundColor: colors.accentSoft },
                  pressed && { backgroundColor: colors.surfaceAlt },
                ]}
              >
                <ThemedText
                  variant="callout"
                  color={active ? colors.accentInk : colors.text}
                  style={[dashStyles.flex, active && dashStyles.semibold]}
                >
                  {item.label}
                </ThemedText>
                {active ? <Ionicons name="checkmark" size={20} color={colors.accentInk} /> : null}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '75%', paddingTop: spacing.sm },
  handle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: TOUCH_TARGET,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
