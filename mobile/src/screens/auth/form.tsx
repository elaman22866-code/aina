// Общие части экранов входа: обёртка с клавиатурой, поле ввода и показ ошибки.
// Держим их здесь, чтобы пять экранов не расходились в отступах и поведении.

import { type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';

import { type AuthErrorCode } from '@/lib/auth';
import { type Messages, useT } from '@/i18n';
import { radius, spacing, usePalette } from '@/theme';

/** Код ошибки Supabase → ключ перевода: authWrongCode, authEmailTaken и так далее. */
export const authErrorKey = (code: AuthErrorCode): keyof Messages =>
  (`auth${code.charAt(0).toUpperCase()}${code.slice(1)}` as keyof Messages);

export function AuthScreen({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const palette = usePalette();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, { color: palette.text }]}>{title}</Text>
        {hint ? <Text style={[styles.hint, { color: palette.muted }]}>{hint}</Text> : null}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const palette = usePalette();
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: palette.muted }]}>{label}</Text>
      <TextInput
        placeholderTextColor={palette.muted}
        style={[styles.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface }]}
        accessibilityLabel={label}
        {...props}
      />
    </View>
  );
}

export function ErrorText({ code }: { code: AuthErrorCode | null }) {
  const t = useT();
  const palette = usePalette();
  if (!code) return null;
  return <Text style={{ color: palette.danger }}>{t(authErrorKey(code))}</Text>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingTop: spacing.xl, paddingBottom: spacing.xl * 2 },
  title: { fontSize: 28, fontWeight: '700' },
  hint: { fontSize: 15, lineHeight: 21 },
  field: { gap: spacing.xs },
  label: { fontSize: 13 },
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 17, minHeight: 48 },
});
