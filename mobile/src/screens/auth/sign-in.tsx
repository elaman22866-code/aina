import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { AuthError, type AuthErrorCode, signIn } from '@/lib/auth';
import { fontFor, usePalette } from '@/theme';

import { AuthScreen, ErrorText, Field } from './form';

export function SignInScreen({ initialEmail = '' }: { initialEmail?: string }) {
  const t = useT();
  const palette = usePalette();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      // Дальше сработает подписка на сессию в AuthProvider, и корневой макет уведёт на вкладки.
      router.replace('/');
    } catch (e) {
      const code = e instanceof AuthError ? e.code : 'unknown';
      // Почта не подтверждена — человеку нужен не текст ошибки, а экран ввода кода из письма.
      if (code === 'emailNotConfirmed') {
        router.push({ pathname: '/verify', params: { email: email.trim(), mode: 'signup' } });
        return;
      }
      setError(code);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('signInTitle')}>
      <Field
        label={t('email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" />
      <ErrorText code={error} />
      <Button title={t('signInAction')} onPress={submit} loading={busy} disabled={!email.trim() || !password} />
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/reset', params: { email: email.trim() } })}
        style={styles.link}
      >
        <Text style={[styles.linkText, { color: palette.accent }]}>{t('forgotPassword')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/sign-up')} style={styles.link}>
        <Text style={[styles.linkText, { color: palette.accent }]}>{t('noAccount')}</Text>
      </Pressable>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  link: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, ...fontFor('400') },
});
