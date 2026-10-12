import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import type { AllergenCode, AvoidCode, DietCode, Lang } from '@/constants';

import { pullProfile, pushProfile } from '@/lib/cloud';
import {
  addMemberTo,
  type Checks,
  checksFor,
  mergeProfiles,
  parseProfile,
  type Profile,
  removeMemberFrom,
  renameMemberIn,
  setActiveMemberIn,
  touch,
  toggleAllergenIn,
  toggleAvoidIn,
  toggleDietIn,
  toggleMemberCodeIn,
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
  /** Что проверяет карточка товара: свои отметки или выбранного члена семьи */
  checks: Checks;
  /** Добавляет члена семьи и возвращает его id (null — не добавлен: пустое имя или семья полна) */
  addMember: (name: string) => string | null;
  removeMember: (id: string) => void;
  renameMember: (id: string, name: string) => void;
  toggleMemberAllergen: (id: string, code: AllergenCode) => void;
  toggleMemberDiet: (id: string, code: DietCode) => void;
  toggleMemberAvoid: (id: string, code: AvoidCode) => void;
  /** Для кого проверять товары: id члена семьи или null — для себя */
  setActiveMember: (id: string | null) => void;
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
        // Если победил телефон, облако нужно догнать. Семья в облако не уходит — сравниваем по времени.
        if (!remote || merged.updatedAt !== remote.updatedAt) pushProfile(merged, id).catch(() => {});
        return merged;
      });
    },
    [initialLang],
  );

  const checks = useMemo(() => checksFor(profile), [profile]);

  const addMember = useCallback(
    (name: string) => {
      if (!name.trim() || profile.members.length >= 8) return null;
      const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      update((p) => addMemberTo(p, name, id));
      return id;
    },
    [profile.members.length, update],
  );

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      ready,
      checks,
      addMember,
      removeMember: (id) => update((p) => removeMemberFrom(p, id)),
      renameMember: (id, name) => update((p) => renameMemberIn(p, id, name)),
      toggleMemberAllergen: (id, code) => update((p) => toggleMemberCodeIn(p, id, 'allergens', code)),
      toggleMemberDiet: (id, code) => update((p) => toggleMemberCodeIn(p, id, 'diets', code)),
      toggleMemberAvoid: (id, code) => update((p) => toggleMemberCodeIn(p, id, 'avoid', code)),
      setActiveMember: (id) => update((p) => setActiveMemberIn(p, id)),
      setLang: (lang) => update((p) => touch(p, { lang })),
      setDisplayName: (displayName) => update((p) => touch(p, { displayName: displayName.trim() || null })),
      setOnboarded: (onboarded) => update((p) => touch(p, { onboarded })),
      toggleAllergen: (code) => update((p) => toggleAllergenIn(p, code)),
      toggleDiet: (code) => update((p) => toggleDietIn(p, code)),
      toggleAvoid: (code) => update((p) => toggleAvoidIn(p, code)),
      syncWithAccount,
    }),
    [profile, ready, update, syncWithAccount, checks, addMember],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext);
  if (!value) throw new Error('useProfile вне ProfileProvider');
  return value;
}

export type { Checks, Profile };
