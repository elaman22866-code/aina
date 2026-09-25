import { router } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/ui';
import { useT } from '@/i18n';
import { AuthError, type AuthErrorCode, requestPasswordReset, setPassword } from '@/lib/auth';

import { AuthScreen, ErrorText, Field } from './form';

/** Шаг 1 сброса: просим прислать код на почту. */
export function ResetScreen({ email: initialEmail }: { email?: string }) {
  const t = useT();
  const [email, setEmail] = useState(initialEmail ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await requestPasswordReset(email);
      router.push({ pathname: '/verify', params: { email: email.trim(), mode: 'recovery' } });
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'unknown');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('resetTitle')}>
      <Field
        label={t('email')}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <ErrorText code={error} />
      <Button title={t('resetAction')} onPress={submit} loading={busy} disabled={!email.trim()} />
    </AuthScreen>
  );
}

/** Шаг 2 сброса: код уже подтверждён, сессия есть — осталось задать пароль. */
export function NewPasswordScreen() {
  const t = useT();
  const [password, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await setPassword(password);
      router.replace('/');
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'unknown');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title={t('resetTitle')}>
      <Field
        label={t('newPassword')}
        value={password}
        onChangeText={setValue}
        secureTextEntry
        autoComplete="new-password"
        placeholder={t('passwordHint')}
      />
      <ErrorText code={error} />
      <Button title={t('savePassword')} onPress={submit} loading={busy} disabled={!password} />
    </AuthScreen>
  );
}
