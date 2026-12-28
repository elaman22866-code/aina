import type { ReactNode } from 'react';
import { Alert, Linking, Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Icon } from './icon';
import { PressableScale } from '@/components/pressable-scale';
import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import { EMERGENCY_NUMBERS } from '@/lib/care/triage';
import { fontFor, radius, shadows, spacing, TOUCH_TARGET, typography, usePalette } from '@/theme';

/** Звонок на экстренный номер. Не открылся (планшет, веб) — говорим набрать вручную. */
export async function callNumber(number: string, failText: string) {
  try {
    await Linking.openURL(`tel:${number}`);
  } catch {
    Alert.alert(failText);
  }
}

/** Две красные кнопки «Вызвать 103» и «Вызвать 112», как в макете «Помощь при отравлении». */
export function EmergencyCallBar() {
  const t = useT();
  const palette = usePalette();
  const numbers = [
    { number: EMERGENCY_NUMBERS.ambulance, label: t('careCall103') },
    { number: EMERGENCY_NUMBERS.unified, label: t('careCall112') },
  ];
  return (
    <View style={styles.callBar}>
      {numbers.map(({ number, label }) => (
        <PressableScale
          key={number}
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={() => callNumber(number, t('careCallFailed', { number }))}
          style={[styles.callButton, shadows.card, { backgroundColor: palette.emergency }]}
        >
          <Icon name="call" size={18} color="#FFFFFF" />
          <ThemedText variant="headline" color="#FFFFFF">
            {label}
          </ThemedText>
        </PressableScale>
      ))}
    </View>
  );
}

/** Красная плашка «Немедленно обратитесь за медицинской помощью, если…» со списком признаков. */
export function EmergencySigns() {
  const t = useT();
  const palette = usePalette();
  const items = [t('careEmergency1'), t('careEmergency2'), t('careEmergency3'), t('careEmergency4'), t('careEmergency5'), t('careEmergency6')];
  return (
    <View style={[styles.signs, { backgroundColor: palette.dangerSoft }]}>
      <View style={styles.signsTitle}>
        <Icon name="alert-circle" size={22} color={palette.dangerInk} />
        <ThemedText variant="headline" color={palette.dangerInk} style={styles.flex}>
          {t('careEmergencyTitle')}
        </ThemedText>
      </View>
      {items.map((item) => (
        <View key={item} style={styles.signRow}>
          <View style={[styles.dot, { backgroundColor: palette.dangerInk }]} />
          <ThemedText variant="subhead" color={palette.dangerInk} style={styles.flex}>
            {item}
          </ThemedText>
        </View>
      ))}
      <EmergencyCallBar />
    </View>
  );
}

/** Поле формы с подписью сверху и быстрыми кнопками справа («Сегодня», «Сейчас»). */
export function Field({
  label,
  value,
  onChangeText,
  quick,
  ...input
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  quick?: { label: string; value: () => string };
} & Omit<TextInputProps, 'value' | 'onChangeText'>) {
  const palette = usePalette();
  return (
    <View style={styles.field}>
      <View style={styles.fieldLabel}>
        <ThemedText variant="footnote" tone="muted" style={styles.flex}>
          {label}
        </ThemedText>
        {quick ? (
          <Pressable onPress={() => onChangeText(quick.value())} hitSlop={spacing.sm} accessibilityRole="button">
            <ThemedText variant="footnote" tone="accent" style={styles.bold}>
              {quick.label}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholderTextColor={palette.muted}
        accessibilityLabel={label}
        style={[
          styles.input,
          input.multiline && styles.multiline,
          { color: palette.text, borderColor: palette.border, backgroundColor: palette.background },
        ]}
        {...input}
      />
    </View>
  );
}

/** «Да / Нет» для вопросов вроде «Обращались к врачу?»: пока не ответили — ни одна не выбрана. */
export function YesNo({ label, value, onChange }: { label: string; value: boolean | null; onChange: (value: boolean) => void }) {
  const t = useT();
  const palette = usePalette();
  return (
    <View style={styles.field}>
      <ThemedText variant="subhead">{label}</ThemedText>
      <View style={styles.yesNo}>
        {[true, false].map((option) => {
          const active = value === option;
          return (
            <Pressable
              key={String(option)}
              onPress={() => onChange(option)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              style={[
                styles.yesNoButton,
                { backgroundColor: active ? palette.accent : palette.surface, borderColor: active ? palette.accent : palette.border },
              ]}
            >
              <ThemedText variant="callout" color={active ? palette.onAccent : palette.text} style={styles.bold}>
                {option ? t('yes') : t('no')}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Отметка чек-листа: зелёная галочка или пустой кружок и подпись. */
export function CheckRow({ done, label, hint }: { done: boolean; label: string; hint?: ReactNode }) {
  const palette = usePalette();
  return (
    <View style={styles.checkRow} accessible accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={label}>
      <View
        style={[
          styles.checkBox,
          { backgroundColor: done ? palette.accent : 'transparent', borderColor: done ? palette.accent : palette.border },
        ]}
      >
        {done ? <Icon name="checkmark" size={16} color={palette.onAccent} /> : null}
      </View>
      <View style={styles.flex}>
        <ThemedText variant="subhead">{label}</ThemedText>
        {hint}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { ...fontFor('700') },
  callBar: { flexDirection: 'row', gap: spacing.sm },
  callButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: TOUCH_TARGET + 8,
    borderRadius: radius.md,
  },
  signs: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  signsTitle: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', marginBottom: spacing.xs },
  signRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', paddingLeft: spacing.xs },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 8 },
  field: { gap: spacing.xs },
  fieldLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: typography.callout.fontSize,
    minHeight: TOUCH_TARGET,
    ...fontFor('400'),
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  yesNo: { flexDirection: 'row', gap: spacing.sm },
  yesNoButton: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start', paddingVertical: spacing.xs },
  checkBox: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});
