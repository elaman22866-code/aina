import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LeafLoader } from '@/components/leaf-loader';
import { SERVER_ENABLED } from '@/constants';
import { AuthProvider, useAuth } from '@/hooks/use-auth';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { deviceLang, useT } from '@/i18n';
import { updateCatalogInBackground } from '@/lib/catalog';
import { getDb } from '@/lib/db';
import { getLexicon } from '@/lib/dictionary';
import { flushSubmissions } from '@/lib/submissions';
import { refreshDictionary, syncHistory } from '@/lib/sync';
import { FONT_FILES, fontFor, loadThemePreference, usePalette } from '@/theme';

// Системная заставка держится, пока не прочитано оформление; дальше до готовности — знак AINA на фоне темы.
SplashScreen.preventAutoHideAsync().catch(() => {});

/** Сколько ждать после первого экрана, прежде чем занять поток словарём и каталогом. */
const WARM_UP_DELAY_MS = 1200;

function BackgroundSync() {
  useEffect(() => {
    const warmUp = setTimeout(() => {
      // Словарь и каталог строятся заранее, чтобы первый скан не ждал индекса синонимов.
      getLexicon().catch(() => {});
      // Свежий каталог из облака — раз в сутки, в фоне; заработает со следующего запуска.
      updateCatalogInBackground();
    }, WARM_UP_DELAY_MS);
    return () => clearTimeout(warmUp);
  }, []);

  useEffect(() => {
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
 * Возвращает true, пока этот переход не случился: «Главная» не должна мелькнуть перед приветствием.
 */
function useAuthRedirect(mounted: boolean) {
  const { enabled, ready, session, guest } = useAuth();
  const { ready: profileReady, profile } = useProfile();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!mounted || !enabled || !ready || !profileReady) return;
    const route = segments[0] ?? '';
    const onPublicScreen = PUBLIC_ROUTES.includes(route);
    const signedIn = session !== null;

    if (!signedIn && !guest && !onPublicScreen) router.replace('/welcome');
    else if (signedIn && onPublicScreen && route !== 'verify' && route !== 'new-password') {
      router.replace(profile.onboarded ? '/' : '/onboarding');
    }
  }, [mounted, enabled, ready, profileReady, session, guest, profile.onboarded, segments, router]);

  return enabled && ready && session === null && !guest && !PUBLIC_ROUTES.includes(segments[0] ?? '');
}

function RootStack() {
  const t = useT();
  const palette = usePalette();
  const { ready: profileReady } = useProfile();
  const { ready: authReady } = useAuth();
  // Шрифт не загрузился (нет места, битый файл) — не держим человека на заставке: системный шрифт лучше.
  const [fontsLoaded, fontsError] = useFonts(FONT_FILES);
  // Выбранное оформление читаем до первого кадра: иначе тёмная тема «мигнула» бы светлой.
  const [themeReady, setThemeReady] = useState(false);
  useEffect(() => {
    loadThemePreference().finally(() => setThemeReady(true));
  }, []);
  const ready = profileReady && authReady && themeReady && (fontsLoaded || fontsError !== null);
  const redirecting = useAuthRedirect(ready);

  useEffect(() => {
    if (themeReady) SplashScreen.hideAsync().catch(() => {});
  }, [themeReady]);

  // Пустой экран здесь выглядел бы чёрным и зависшим — показываем знак.
  const launch = (
    <View style={[styles.launch, { backgroundColor: palette.background }]}>
      {themeReady ? <LeafLoader size={84} /> : null}
    </View>
  );
  if (!ready) return launch;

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
  // Из сканера карточка не «наезжает» светлым листом на камеру, а проявляется на её месте: скан и вердикт —
  // одно движение (рамка стянулась → карточка → «печать вердикта»).
  const scanResultScreen = { ...productScreen, animation: 'fade' as const };

  return (
    <>
      <BackgroundSync />
      <Stack
        screenOptions={{
          headerBackTitle: '',
          // Без этого шапка остаётся белой поверх тёмного экрана.
          headerStyle: { backgroundColor: palette.background },
          headerShadowVisible: false,
          headerTitleAlign: 'center',
          headerTintColor: palette.text,
          headerTitleStyle: { fontFamily: fontFor('700').fontFamily },
          contentStyle: { backgroundColor: palette.background },
          // Единый вход стек-экранов: справа, с лёгким параллаксом предыдущего. На iOS это системный переход,
          // на Android по умолчанию было бы проявление снизу — берём тот же «iOS-сдвиг».
          animation: Platform.OS === 'android' ? 'ios_from_right' : 'default',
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
        <Stack.Screen name="barcode/[code]" options={scanResultScreen} />
        <Stack.Screen name="product/[id]" options={productScreen} />
        {/* Шторка: свайп вниз с резиновым сопротивлением на iOS — это действие поверх сканера, а не новый раздел. */}
        <Stack.Screen name="compose" options={{ title: t('composeTitle'), presentation: 'modal' }} />
        <Stack.Screen name="news" options={{ title: t('newsTitle') }} />
        <Stack.Screen name="member/[id]" options={{ title: t('familyTitle') }} />
        {/* Разделы со своей шапкой внутри экрана (ScreenHeader). */}
        <Stack.Screen name="search" options={{ title: t('tabSearch'), headerShown: false, animation: 'fade' }} />
        <Stack.Screen name="registry" options={{ title: t('tileRegistry'), headerShown: false }} />
        <Stack.Screen name="assistant" options={{ title: t('tileAssistant'), headerShown: false }} />
        <Stack.Screen name="halal" options={{ title: t('halalTitle'), headerShown: false }} />
        <Stack.Screen name="care/index" options={{ title: t('careTitle'), headerShown: false }} />
        <Stack.Screen name="care/check" options={{ title: t('careCheckTitle') }} />
        <Stack.Screen name="care/incident/[id]" options={{ title: t('careIncidentTitle') }} />
        <Stack.Screen name="care/plan/[id]" options={{ title: t('carePlanTitle') }} />
        <Stack.Screen name="care/document/[id]" options={{ title: t('careDocKsek') }} />
      </Stack>
      {redirecting ? <View style={StyleSheet.absoluteFill}>{launch}</View> : null}
    </>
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

const styles = StyleSheet.create({
  launch: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
