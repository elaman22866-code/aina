import * as SecureStore from '@/lib/secure-storage';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { type AllergenCode, type Lang, LANGS } from '@/constants';

const PROFILE_KEY = 'sostav.profile';

export type Profile = {
  lang: Lang;
  allergens: AllergenCode[];
};

type ProfileContextValue = {
  profile: Profile;
  ready: boolean;
  setLang: (lang: Lang) => void;
  toggleAllergen: (code: AllergenCode) => void;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>({ lang: initialLang, allergens: [] });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Профиль (включая аллергии) — данные о здоровье: только SecureStore на устройстве.
    SecureStore.getItemAsync(PROFILE_KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Profile>;
        setProfile((current) => ({
          lang: saved.lang && LANGS.includes(saved.lang) ? saved.lang : current.lang,
          allergens: Array.isArray(saved.allergens) ? saved.allergens : [],
        }));
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const update = useCallback((change: (p: Profile) => Profile) => {
    setProfile((current) => {
      const next = change(current);
      SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      ready,
      setLang: (lang) => update((p) => ({ ...p, lang })),
      toggleAllergen: (code) =>
        update((p) => ({
          ...p,
          allergens: p.allergens.includes(code) ? p.allergens.filter((c) => c !== code) : [...p.allergens, code],
        })),
    }),
    [profile, ready, update],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile вне ProfileProvider');
  return value;
}
