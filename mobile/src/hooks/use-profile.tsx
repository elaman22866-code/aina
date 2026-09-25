import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import type { AllergenCode, AvoidCode, DietCode, Lang } from '@/constants';

import { pullProfile, pushProfile } from '@/lib/cloud';
import {
  mergeProfiles,
  parseProfile,
  type Profile,
  touch,
  toggleAllergenIn,
  toggleAvoidIn,
  toggleDietIn,
} from '@/lib/profile';
import * as SecureStore from '@/lib/secure-storage';

const PROFILE_KEY = 'sostav.profile';

type ProfileContextValue = {
  profile: Profile;
  ready: boolean;
  setLang: (lang: Lang) => void;
  setDisplayName: (name: string) => void;
  setOnboarded: (value: boolean) => void;
  toggleAllergen: (code: AllergenCode) => void;
  toggleDiet: (code: DietCode) => void;
  toggleAvoid: (code: AvoidCode) => void;
  /** Слияние с профилем из облака после входа: выигрывает тот, что изменён позже. */
  syncWithAccount: (userId: string) => Promise<void>;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>(() => parseProfile(null, initialLang));
  const [ready, setReady] = useState(false);
  // Пользователь вошёл в аккаунт — каждое изменение профиля уезжает в облако.
  const userId = useRef<string | null>(null);

  useEffect(() => {
    // Профиль (включая аллергии) — данные о здоровье: только защищённое хранилище устройства.
    SecureStore.getItemAsync(PROFILE_KEY)
      .then((raw) => setProfile(parseProfile(raw, initialLang)))
      .catch(() => {})
      .finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = useCallback((change: (p: Profile) => Profile) => {
    setProfile((current) => {
      const next = change(current);
      SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(next)).catch(() => {});
      if (userId.current) pushProfile(next, userId.current).catch(() => {});
      return next;
    });
  }, []);

  const syncWithAccount = useCallback(
    async (id: string) => {
      userId.current = id;
      const remote = await pullProfile(id, initialLang).catch(() => null);
      setProfile((current) => {
        const merged = mergeProfiles(current, remote);
        SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(merged)).catch(() => {});
        // Если победил телефон, облако нужно догнать.
        if (merged !== remote) pushProfile(merged, id).catch(() => {});
        return merged;
      });
    },
    [initialLang],
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      ready,
      setLang: (lang) => update((p) => touch(p, { lang })),
      setDisplayName: (displayName) => update((p) => touch(p, { displayName: displayName.trim() || null })),
      setOnboarded: (onboarded) => update((p) => touch(p, { onboarded })),
      toggleAllergen: (code) => update((p) => toggleAllergenIn(p, code)),
      toggleDiet: (code) => update((p) => toggleDietIn(p, code)),
      toggleAvoid: (code) => update((p) => toggleAvoidIn(p, code)),
      syncWithAccount,
    }),
    [profile, ready, update, syncWithAccount],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile вне ProfileProvider');
  return value;
}

export type { Profile };
