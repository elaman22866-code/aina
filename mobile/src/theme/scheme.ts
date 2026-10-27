import { useSyncExternalStore } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

import { getItemAsync, setItemAsync } from '@/lib/secure-storage';

/**
 * Оформление приложения: как в системе, всегда светлое или всегда тёмное. Выбор хранится только на
 * телефоне (SecureStore) — в облачный профиль не уходит: тема — свойство устройства, а не человека.
 *
 * Палитра берёт схему из `useScheme`, а не напрямую из `useColorScheme`. На телефоне выбор ещё и
 * передаётся системе (`Appearance.setColorScheme`): тогда клавиатура, статус-бар («auto»), алерты
 * и шторки тоже становятся светлыми или тёмными вместе с приложением.
 */
export type ThemePreference = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

const KEY = 'aina.theme';
const PREFERENCES: readonly ThemePreference[] = ['system', 'light', 'dark'];

let preference: ThemePreference = 'system';
const listeners = new Set<() => void>();

function apply(next: ThemePreference) {
  preference = next;
  // В браузере смены темы на уровне системы нет — там хватает нашей палитры.
  if (Platform.OS !== 'web' && typeof Appearance.setColorScheme === 'function') {
    Appearance.setColorScheme(next === 'system' ? 'unspecified' : next);
  }
  listeners.forEach((listener) => listener());
}

/** Сменить оформление и запомнить выбор. */
export function setThemePreference(next: ThemePreference) {
  apply(next);
  setItemAsync(KEY, next).catch(() => {});
}

/** Прочитать сохранённый выбор при запуске — до того, как уберётся заставка, чтобы экран не мигнул. */
export async function loadThemePreference() {
  try {
    const saved = await getItemAsync(KEY);
    if (saved && PREFERENCES.includes(saved as ThemePreference)) apply(saved as ThemePreference);
  } catch {
    // Нет доступа к хранилищу — остаёмся «как в системе».
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, () => preference, () => preference);
}

/** Схема, по которой красится приложение: выбор человека, а «как в системе» — схема телефона. */
export function useScheme(): Scheme {
  const chosen = useThemePreference();
  const system = useColorScheme();
  if (chosen !== 'system') return chosen;
  return system === 'dark' ? 'dark' : 'light';
}
