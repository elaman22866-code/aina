import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/ui';
import { OTP_LENGTH } from '@/constants';
import { useT } from '@/i18n';
import { AuthError, type AuthErrorCode, isCode, resendCode, verifyCode } from '@/lib/auth';
import { fontFor, usePalette } from '@/theme';

import { AuthScreen, ErrorText, Field } from './form';

/**
 * Код из письма. После регистрации он сразу открывает приложение,
 * после сброса пароля — ведёт на экран нового пароля.
 */
export function VerifyScreen({ email, mode }: { email: string; mode: 'signup' | 'recovery' }) {
  const t = useT();
  const palette = usePalette();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<AuthErrorCode | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await verifyCode(email, code, mode);
      if (mode === 'recovery') router.replace({ pathname: '/new-password' });
      else router.replace('/onboarding');
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'unknown');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError(null);
    setResent(false);
    try {
      await resendCode(email, mode);
      setResent(true);
    } catch (e) {
      setError(e instanceof AuthError ? e.code : 'unknown');
    }
  }

  return (
    <AuthScreen title={t('verifyTitle')} hint={t('verifyHint', { email })}>
      <Field
        label={t('verifyTitle')}
        value={code}
        onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={OTP_LENGTH}
        style={styles.code}
      />
      <ErrorText code={error} />
      {resent ? <Text style={{ color: palette.muted }}>{t('verifyResent')}</Text> : null}
      <Button title={t('verifyAction')} onPress={submit} loading={busy} disabled={!isCode(code)} />
      <Pressable accessibilityRole="button" onPress={resend} style={styles.link}>
        <Text style={[styles.linkText, { color: palette.accent }]}>{t('verifyResend')}</Text>
      </Pressable>
      {mode === 'signup' ? (
        // Без своей почтовой службы Supabase шлёт стандартное письмо со ссылкой: переход по ней
        // подтверждает адрес, и дальше остаётся обычный вход по паролю (supabase/README.md).
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace({ pathname: '/sign-in', params: { email } })}
          style={styles.link}
        >
          <Text style={[styles.linkText, styles.center, { color: palette.accent }]}>{t('verifyLinkInstead')}</Text>
        </Pressable>
      ) : null}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  code: { fontSize: 28, letterSpacing: 8, textAlign: 'center', ...fontFor('400', 'display') },
  link: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  linkText: { fontSize: 15, ...fontFor('400') },
  center: { textAlign: 'center' },
});
