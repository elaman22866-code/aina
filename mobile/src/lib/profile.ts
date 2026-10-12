// Профиль пользователя: язык, аллергии, диеты и что избегать. Хранится на телефоне,
// а при входе в аккаунт синхронизируется с Supabase. Чистые функции — их проверяют тесты.
//
// Семья: у каждого члена семьи свои аллергии, питание и «чего избегать», и товар можно проверить
// «для кого» — для себя или для ребёнка (`checksFor`). Семья хранится только на телефоне: в облачной
// таблице профилей для неё пока нет колонки, а при слиянии с облаком она не теряется.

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

export type Member = {
  id: string;
  name: string;
  allergens: AllergenCode[];
  diets: DietCode[];
  avoid: AvoidCode[];
};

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
  /** Члены семьи — только на телефоне */
  members: Member[];
  /** Для кого проверяем товары: id члена семьи, null — для себя */
  activeMember: string | null;
};

/** Чьи ограничения проверяет карточка: свои или выбранного члена семьи. */
export type Checks = {
  allergens: AllergenCode[];
  diets: DietCode[];
  avoid: AvoidCode[];
  /** Имя члена семьи; null — проверяем для себя */
  name: string | null;
  memberId: string | null;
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
  members: [],
  activeMember: null,
});

const keep = <T extends string>(allowed: readonly T[], values: unknown): T[] =>
  Array.isArray(values) ? allowed.filter((code) => values.includes(code)) : [];

const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

const MAX_MEMBERS = 8;

function parseMembers(value: unknown): Member[] {
  if (!Array.isArray(value)) return [];
  const members: Member[] = [];
  for (const item of value.slice(0, MAX_MEMBERS)) {
    if (typeof item !== 'object' || item === null) continue;
    const { id, name, allergens, diets, avoid } = item as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || !name.trim()) continue;
    members.push({
      id,
      name: name.trim(),
      allergens: keep(ALLERGEN_CODES, allergens),
      diets: keep(DIET_CODES, diets),
      avoid: keep(AVOID_CODES, avoid),
    });
  }
  return members;
}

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
  const members = parseMembers(saved.members);
  const active = typeof saved.activeMember === 'string' ? saved.activeMember : null;
  return {
    displayName: typeof saved.displayName === 'string' ? saved.displayName : null,
    lang: isLang(saved.lang) ? saved.lang : base.lang,
    allergens: keep(ALLERGEN_CODES, saved.allergens),
    diets: keep(DIET_CODES, saved.diets),
    avoid: keep(AVOID_CODES, saved.avoid),
    onboarded: saved.onboarded === true,
    updatedAt: typeof saved.updatedAt === 'string' ? saved.updatedAt : base.updatedAt,
    members,
    activeMember: members.some((m) => m.id === active) ? active : null,
  };
}

/**
 * Слияние профиля телефона и облака: выигрывает тот, что изменён позже.
 * Профиль целиком, а не по полям: иначе снятая на телефоне аллергия могла бы вернуться из облака.
 * Семья живёт только на телефоне — её берём с телефона, кто бы ни выиграл.
 */
export function mergeProfiles(local: Profile, remote: Profile | null): Profile {
  if (!remote) return local;
  if (Date.parse(remote.updatedAt) <= Date.parse(local.updatedAt)) return local;
  return { ...remote, members: local.members, activeMember: local.activeMember };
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
    members: [],
    activeMember: null,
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

/** Что проверять сейчас: выбранного члена семьи или свои отметки. */
export function checksFor(profile: Profile): Checks {
  const member = profile.members.find((m) => m.id === profile.activeMember);
  if (member) return { allergens: member.allergens, diets: member.diets, avoid: member.avoid, name: member.name, memberId: member.id };
  return { allergens: profile.allergens, diets: profile.diets, avoid: profile.avoid, name: null, memberId: null };
}

/** Новый член семьи: возвращает профиль и id добавленного. Пустое имя и больше восьми — нельзя. */
export function addMemberTo(profile: Profile, name: string, id: string): Profile {
  const clean = name.trim();
  if (!clean || profile.members.length >= MAX_MEMBERS) return profile;
  return touch(profile, { members: [...profile.members, { id, name: clean, allergens: [], diets: [], avoid: [] }] });
}

export function removeMemberFrom(profile: Profile, id: string): Profile {
  return touch(profile, {
    members: profile.members.filter((m) => m.id !== id),
    activeMember: profile.activeMember === id ? null : profile.activeMember,
  });
}

export function renameMemberIn(profile: Profile, id: string, name: string): Profile {
  const clean = name.trim();
  if (!clean) return profile;
  return touch(profile, { members: profile.members.map((m) => (m.id === id ? { ...m, name: clean } : m)) });
}

type MemberCodes = { allergens: AllergenCode; diets: DietCode; avoid: AvoidCode };

export function toggleMemberCodeIn<K extends keyof MemberCodes>(profile: Profile, id: string, kind: K, code: MemberCodes[K]): Profile {
  return touch(profile, {
    members: profile.members.map((m) => (m.id === id ? { ...m, [kind]: toggleIn(m[kind] as MemberCodes[K][], code) } : m)),
  });
}

/** Для кого проверять: член семьи или null — для себя. Несуществующий id сбрасывает на себя. */
export function setActiveMemberIn(profile: Profile, id: string | null): Profile {
  return touch(profile, { activeMember: id && profile.members.some((m) => m.id === id) ? id : null });
}
