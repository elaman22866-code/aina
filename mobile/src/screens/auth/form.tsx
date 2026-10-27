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

import { Illustration, type IllustrationName } from '@/components/illustration';

import { type AuthErrorCode } from '@/lib/auth';
import { type Messages, useT } from '@/i18n';
import { fontFor, radius, spacing, usePalette } from '@/theme';

/** Код ошибки Supabase → ключ перевода: authWrongCode, authEmailTaken и так далее. */
export const authErrorKey = (code: AuthErrorCode): keyof Messages =>
  (`auth${code.charAt(0).toUpperCase()}${code.slice(1)}` as keyof Messages);

export function AuthScreen({
  title,
  hint,
  art,
  children,
}: {
  title: string;
  hint?: string;
  /** Иллюстрация над заголовком — на онбординге: экран «настроим под вас» не должен быть голой анкетой. */
  art?: IllustrationName;
  children: ReactNode;
}) {
  const palette = usePalette();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {art ? (
          <View style={styles.art}>
            <Illustration name={art} size={132} />
          </View>
        ) : null}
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
  art: { alignItems: 'flex-start', marginBottom: -8 },
  content: { padding: spacing.lg, gap: spacing.md, paddingTop: spacing.xl, paddingBottom: spacing.xl * 2 },
  title: { fontSize: 28, ...fontFor('700', 'display') },
  hint: { fontSize: 15, lineHeight: 21, ...fontFor('400') },
  field: { gap: spacing.xs },
  label: { fontSize: 13, ...fontFor('400') },
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 17, minHeight: 48, ...fontFor('400') },
});
