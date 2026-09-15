import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SERVER_ENABLED } from '@/constants';
import { ProfileProvider, useProfile } from '@/hooks/use-profile';
import { deviceLang, useT } from '@/i18n';
import { getDb } from '@/lib/db';
import { getLexicon } from '@/lib/dictionary';
import { refreshDictionary, syncHistory } from '@/lib/sync';

function BackgroundSync() {
  useEffect(() => {
    // Словарь строится заранее, чтобы первый скан не ждал индекса синонимов.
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

function RootStack() {
  const t = useT();
  const { ready } = useProfile();
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerBackTitle: '' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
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
        <BackgroundSync />
        <RootStack />
        <StatusBar style="auto" />
      </ProfileProvider>
    </SafeAreaProvider>
  );
}
