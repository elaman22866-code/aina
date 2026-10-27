import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { AuthError, type AuthErrorCode, signUp } from '@/lib/auth';
import { fontFor, usePalette } from '@/theme';

import { AuthScreen, ErrorText, Field } from './form';

export function SignUpScreen() {
  const t = useT();
  const palette = usePalette();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const session = await signUp(email, password);
      if (session) {
        // Подтверждение почты в Supabase выключено — человек уже вошёл, ждать кода нечего.
        router.replace('/onboarding');
      } else {
        // Пароль дальше не нужен: вход произойдёт по коду из письма.
        router.push({ pathname: '/verify', params: { email: email.trim(), mode: 'signup' } });
      }
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'unknown');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('signUpTitle')}>
      <Field
        label={t('email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <Field
        label={t('password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
        placeholder={t('passwordHint')}
      />
      <ErrorText code={error} />
      <Button title={t('signUpAction')} onPress={submit} loading={busy} disabled={!email.trim() || !password} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace({ pathname: '/sign-in', params: { email: email.trim() } })}
        style={styles.link}
      >
        <Text style={[styles.linkText, { color: palette.accent }]}>{t('haveAccount')}</Text>
      </Pressable>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  link: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, ...fontFor('400') },
});
