import { ALLERGEN_IMPLIES, type AllergenCode } from '@/constants';

import type { Allergens } from './types';

export type PersonalWarnings = {
  contains: AllergenCode[];
  mayContain: AllergenCode[];
};

/**
 * Совпадения аллергенов продукта с профилем пользователя. Считается только на устройстве —
 * профиль никогда не уходит на сервер.
 */
export function personalWarnings(product: Allergens, profile: AllergenCode[]): PersonalWarnings {
  const matches = (present: string[]) =>
    profile.filter((code) => {
      const triggers = [code, ...(ALLERGEN_IMPLIES[code] ?? [])];
      return triggers.some((t) => present.includes(t));
    });

  const contains = matches(product.contains);
  const mayContain = matches(product.may_contain).filter((code) => !contains.includes(code));
  return { contains, mayContain };
}
