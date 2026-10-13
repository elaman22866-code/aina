import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SERVER_ENABLED } from '@/constants';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { deviceLang, useT } from '@/i18n';
import { updateCatalogInBackground } from '@/lib/catalog';
import { getDb } from '@/lib/db';
import { getLexicon } from '@/lib/dictionary';
import { flushSubmissions } from '@/lib/submissions';
import { refreshDictionary, syncHistory } from '@/lib/sync';
import { usePalette } from '@/theme';

function BackgroundSync() {
  useEffect(() => {
    // Словарь и каталог строятся заранее, чтобы первый скан не ждал индекса синонимов.
    getLexicon().catch(() => {});
    // Свежий каталог из облака — раз в сутки, в фоне; заработает со следующего запуска.
    updateCatalogInBackground();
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

/** Заявки «товар от пользователя», не ушедшие без сети, — при входе и возвращении в приложение. */
function SubmissionsSync() {
  const { userId } = useAuth();
  useEffect(() => {
    if (!userId) return;
    flushSubmissions(userId);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && flushSubmissions(userId));
    return () => sub.remove();
  }, [userId]);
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
  const bareHeader = (title: string) => ({
    title,
    headerTitle: '',
    headerShadowVisible: false,
    headerStyle: { backgroundColor: palette.background },
  });
  // Карточка товара: системной шапки нет — её заменяет пастельная сцена с фото и своими круглыми
  // кнопками «назад» и «в избранное» (screens/product). title нужен для заголовка вкладки в вебе.
  const productScreen = { title: t('appName'), headerShown: false };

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
      <Stack.Screen name="sign-in" options={bareHeader(t('signInTitle'))} />
      <Stack.Screen name="sign-up" options={bareHeader(t('signUpTitle'))} />
      <Stack.Screen name="verify" options={bareHeader(t('verifyTitle'))} />
      <Stack.Screen name="reset" options={bareHeader(t('resetTitle'))} />
      <Stack.Screen name="new-password" options={bareHeader(t('resetTitle'))} />
      <Stack.Screen name="onboarding" options={{ ...bareHeader(t('onboardingTitle')), headerBackVisible: false }} />
      <Stack.Screen name="barcode/[code]" options={productScreen} />
      <Stack.Screen name="product/[id]" options={productScreen} />
      <Stack.Screen name="compose" options={{ title: t('composeTitle') }} />
      <Stack.Screen name="news" options={{ title: t('newsTitle') }} />
      <Stack.Screen name="member/[id]" options={{ title: t('familyTitle') }} />
      <Stack.Screen name="halal" options={{ title: t('halalTitle') }} />
      <Stack.Screen name="alerts" options={{ title: t('alertsTitle') }} />
      <Stack.Screen name="care/index" options={{ title: t('careTitle') }} />
      <Stack.Screen name="care/check" options={{ title: t('careCheckTitle') }} />
      <Stack.Screen name="care/incident/[id]" options={{ title: t('careIncidentTitle') }} />
      <Stack.Screen name="care/plan/[id]" options={{ title: t('carePlanTitle') }} />
      <Stack.Screen name="care/document/[id]" options={{ title: t('careDocKsek') }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ProfileProvider initialLang={deviceLang()}>
        <AuthProvider>
          <BackgroundSync />
          <SubmissionsSync />
          <RootStack />
          <StatusBar style="auto" />
        </AuthProvider>
      </ProfileProvider>
    </SafeAreaProvider>
  );
}
