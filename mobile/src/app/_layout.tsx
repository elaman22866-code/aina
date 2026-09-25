import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SERVER_ENABLED } from '@/constants';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { deviceLang, useT } from '@/i18n';
import { getDb } from '@/lib/db';
import { getLexicon } from '@/lib/dictionary';
import { refreshDictionary, syncHistory } from '@/lib/sync';
import { usePalette } from '@/theme';

function BackgroundSync() {
  useEffect(() => {
    // Словарь и каталог строятся заранее, чтобы первый скан не ждал индекса синонимов.
    getLexicon().catch(() => {});
    if (!SERVER_ENABLED) return;
    // С сервером: обновление словаря и выгрузка истории при запуске и возвращении в приложение.
    const run = () => {
      getDb()
        .then(() => Promise.allSettled([refreshDictionary(), syncHistory()]))
        .catch(() => {});
    };
    run();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && run());
    return () => sub.remove();
  }, []);
  return null;
}

// Экраны, которые открыты без входа.
const PUBLIC_ROUTES = ['welcome', 'sign-in', 'sign-up', 'verify', 'reset', 'new-password'];

/**
 * Пока аккаунтов нет (ключи Supabase не заданы) — приложение открывается сразу.
 * С аккаунтами: без сессии и без выбора «без аккаунта» пользователь попадает на экран входа.
 */
function useAuthRedirect() {
  const { enabled, ready, session, guest } = useAuth();
  const { ready: profileReady, profile } = useProfile();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!enabled || !ready || !profileReady) return;
    const route = segments[0] ?? '';
    const onPublicScreen = PUBLIC_ROUTES.includes(route);
    const signedIn = session !== null;

    if (!signedIn && !guest && !onPublicScreen) router.replace('/welcome');
    else if (signedIn && onPublicScreen && route !== 'verify' && route !== 'new-password') {
      router.replace(profile.onboarded ? '/' : '/onboarding');
    }
  }, [enabled, ready, profileReady, session, guest, profile.onboarded, segments, router]);
}

function RootStack() {
  const t = useT();
  const palette = usePalette();
  const { ready: profileReady } = useProfile();
  const { ready: authReady } = useAuth();
  useAuthRedirect();

  if (!profileReady || !authReady) return null;

  // На экранах входа крупный заголовок уже есть внутри экрана — в шапке он дублировался бы.
  // Шапка остаётся ради стрелки «назад» и сливается с фоном; title нужен для заголовка вкладки в вебе.
  const authScreen = (title: string) => ({
    title,
    headerTitle: '',
    headerShadowVisible: false,
    headerStyle: { backgroundColor: palette.background },
  });

  return (
    <Stack
      screenOptions={{
        headerBackTitle: '',
        // Без этого шапка остаётся белой поверх тёмного экрана.
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
        contentStyle: { backgroundColor: palette.background },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={authScreen(t('signInTitle'))} />
      <Stack.Screen name="sign-up" options={authScreen(t('signUpTitle'))} />
      <Stack.Screen name="verify" options={authScreen(t('verifyTitle'))} />
      <Stack.Screen name="reset" options={authScreen(t('resetTitle'))} />
      <Stack.Screen name="new-password" options={authScreen(t('resetTitle'))} />
      <Stack.Screen name="onboarding" options={{ ...authScreen(t('onboardingTitle')), headerBackVisible: false }} />
      <Stack.Screen name="barcode/[code]" options={{ title: t('appName') }} />
      <Stack.Screen name="product/[id]" options={{ title: t('appName') }} />
      <Stack.Screen name="compose" options={{ title: t('composeTitle') }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ProfileProvider initialLang={deviceLang()}>
        <AuthProvider>
          <BackgroundSync />
          <RootStack />
          <StatusBar style="auto" />
        </AuthProvider>
      </ProfileProvider>
    </SafeAreaProvider>
  );
}
