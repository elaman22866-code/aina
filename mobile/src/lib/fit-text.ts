// Причина вердикта «подходит ли вам» → строка на языке пользователя.
// Чистая функция: её зовут и плашка карточки (через useFitReasonText), и ассистент,
// у которого нет React-контекста.

import type { Lang } from '@/constants';
import type { Messages } from '@/i18n/ru';

import type { FitReason } from './fit';
import { formatNumber } from './format';

export type Translate = (key: keyof Messages, params?: Record<string, string | number>) => string;

/**
 * `itemName` переводит ключ словаря в название («palm-oil» → «пальмовое масло»): названия
 * ингредиентов уже переведены в словаре и в src/i18n не дублируются.
 */
export function fitReasonText(reason: FitReason, lang: Lang, t: Translate, itemName: (key: string) => string): string {
  const allergen = (code: string) => t(`allergen_${code}` as 'allergen_milk');
  const item = (key?: string) => (key ? itemName(key) : '');

  switch (reason.source) {
    case 'allergen':
      return t('fitReasonAllergen', { name: allergen(reason.code) });
    case 'trace':
      return t('fitReasonTrace', { name: allergen(reason.code) });
    case 'diet':
      if (reason.code === 'halal' && reason.severity === 'info') {
        return reason.detail ? t('fitHalalCert', { cert: reason.detail }) : t('fitHalalCertified');
      }
      return t('fitReasonDiet', {
        diet: t(`diet_${reason.code}` as 'diet_halal'),
        what: item(reason.detail),
      });
    case 'avoid':
      return reason.code === 'additives'
        ? t('fitReasonAdditives', { count: reason.detail ?? '' })
        : t('fitReasonFound', { what: item(reason.detail) });
    case 'nutrient':
      return t(reason.code === 'salt' ? 'fitReasonSalt' : 'fitReasonSugar', {
        value: reason.detail ? formatNumber(Number(reason.detail), lang) : '',
      });
    case 'composition':
      return t('fitReasonComposition');
  }
}
