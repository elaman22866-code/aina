// Профиль пользователя: язык, аллергии, диеты и что избегать. Хранится на телефоне,
// а при входе в аккаунт синхронизируется с Supabase. Чистые функции — их проверяют тесты.

import {
  type AllergenCode,
  ALLERGEN_CODES,
  type AvoidCode,
  AVOID_CODES,
  type DietCode,
  DIET_CODES,
  type Lang,
  LANGS,
} from '@/constants';

export type Profile = {
  displayName: string | null;
  lang: Lang;
  allergens: AllergenCode[];
  diets: DietCode[];
  avoid: AvoidCode[];
  /** Пользователь прошёл настройку профиля после регистрации */
  onboarded: boolean;
  /** Время последнего изменения — по нему решается спор между телефоном и облаком */
  updatedAt: string;
};

export type RemoteProfile = {
  id: string;
  display_name: string | null;
  lang: string;
  allergens: string[];
  diets: string[];
  avoid: string[];
  onboarded: boolean;
  updated_at: string;
};

export const emptyProfile = (lang: Lang): Profile => ({
  displayName: null,
  lang,
  allergens: [],
  diets: [],
  avoid: [],
  onboarded: false,
  updatedAt: new Date(0).toISOString(),
});

const keep = <T extends string>(allowed: readonly T[], values: unknown): T[] =>
  Array.isArray(values) ? allowed.filter((code) => values.includes(code)) : [];

const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

/** Разбор сохранённого профиля. Старый формат (только язык и аллергии) тоже читается. */
export function parseProfile(raw: string | null, fallbackLang: Lang): Profile {
  const base = emptyProfile(fallbackLang);
  if (!raw) return base;
  let saved: Partial<Profile> & Record<string, unknown>;
  try {
    saved = JSON.parse(raw);
  } catch {
    return base;
  }
  return {
    displayName: typeof saved.displayName === 'string' ? saved.displayName : null,
    lang: isLang(saved.lang) ? saved.lang : base.lang,
    allergens: keep(ALLERGEN_CODES, saved.allergens),
    diets: keep(DIET_CODES, saved.diets),
    avoid: keep(AVOID_CODES, saved.avoid),
    onboarded: saved.onboarded === true,
    updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : base.updatedAt,
  };
}

/**
 * Слияние профиля телефона и облака: выигрывает тот, что изменён позже.
 * Профиль целиком, а не по полям: иначе снятая на телефоне аллергия могла бы вернуться из облака.
 */
export function mergeProfiles(local: Profile, remote: Profile | null): Profile {
  if (!remote) return local;
  return Date.parse(remote.updatedAt) > Date.parse(local.updatedAt) ? remote : local;
}

export function fromRemote(row: RemoteProfile, fallbackLang: Lang): Profile {
  return {
    displayName: row.display_name,
    lang: isLang(row.lang) ? row.lang : fallbackLang,
    allergens: keep(ALLERGEN_CODES, row.allergens),
    diets: keep(DIET_CODES, row.diets),
    avoid: keep(AVOID_CODES, row.avoid),
    onboarded: row.onboarded === true,
    updatedAt: row.updated_at,
  };
}

export function toRemote(profile: Profile, userId: string): RemoteProfile {
  return {
    id: userId,
    display_name: profile.displayName,
    lang: profile.lang,
    allergens: profile.allergens,
    diets: profile.diets,
    avoid: profile.avoid,
    onboarded: profile.onboarded,
    updated_at: profile.updatedAt,
  };
}

/** Изменение профиля всегда обновляет отметку времени — от неё зависит слияние. */
export function touch(profile: Profile, change: Partial<Profile>): Profile {
  return { ...profile, ...change, updatedAt: new Date().toISOString() };
}

const toggleIn = <T extends string>(list: T[], code: T): T[] =>
  list.includes(code) ? list.filter((c) => c !== code) : [...list, code];

export const toggleAllergenIn = (profile: Profile, code: AllergenCode) =>
  touch(profile, { allergens: toggleIn(profile.allergens, code) });
export const toggleDietIn = (profile: Profile, code: DietCode) =>
  touch(profile, { diets: toggleIn(profile.diets, code) });
export const toggleAvoidIn = (profile: Profile, code: AvoidCode) =>
  touch(profile, { avoid: toggleIn(profile.avoid, code) });
