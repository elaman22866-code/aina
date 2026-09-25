import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui';
import { useAuth } from '@/hooks/use-auth';
import { useT } from '@/i18n';
import { RISK_COLORS, spacing, usePalette } from '@/theme';

/** Первый экран без аккаунта: регистрация, вход и мелкая ссылка «без аккаунта». */
export function WelcomeScreen() {
  const t = useT();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { continueAsGuest } = useAuth();

  return (
    <View style={[styles.container, { backgroundColor: palette.background, paddingTop: insets.top + spacing.xl }]}>
      <View style={styles.hero}>
        <View style={styles.lights}>
          {(['green', 'yellow', 'red'] as const).map((risk) => (
            <View key={risk} style={[styles.light, { backgroundColor: RISK_COLORS[risk].fill }]} />
          ))}
        </View>
        <Text style={[styles.title, { color: palette.text }]}>{t('welcomeTitle')}</Text>
        <Text style={[styles.subtitle, { color: palette.muted }]}>{t('welcomeSubtitle')}</Text>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Button title={t('welcomeSignUp')} onPress={() => router.push('/sign-up')} />
        <Button title={t('welcomeSignIn')} variant="secondary" onPress={() => router.push('/sign-in')} />
        <Pressable
          accessibilityRole="button"
          onPress={() => continueAsGuest().then(() => router.replace('/'))}
          style={styles.guest}
        >
          <Text style={[styles.guestText, { color: palette.muted }]}>{t('welcomeGuest')}</Text>
        </Pressable>
        <Text style={[styles.guestHint, { color: palette.muted }]}>{t('welcomeGuestHint')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: spacing.lg, justifyContent: 'space-between' },
  hero: { flex: 1, justifyContent: 'center', gap: spacing.md },
  lights: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  light: { width: 28, height: 28, borderRadius: 14 },
  title: { fontSize: 40, fontWeight: '800' },
  subtitle: { fontSize: 17, lineHeight: 24 },
  actions: { gap: spacing.md },
  guest: { alignItems: 'center', paddingVertical: spacing.md, minHeight: 44, justifyContent: 'center' },
  guestText: { fontSize: 15, textDecorationLine: 'underline' },
  guestHint: { fontSize: 13, textAlign: 'center' },
});
