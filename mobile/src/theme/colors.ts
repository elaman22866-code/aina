// Цвета приложения. Своя палитра: синий бренда плюс светофор оценки.
//
// Правило, которое нельзя нарушать: цвет никогда не единственный носитель смысла.
// Рядом со светофором всегда есть подпись — иначе приложение бесполезно для человека,
// который не различает красный и зелёный.

import { useColorScheme } from 'react-native';

import type { Risk } from '@/constants';

/** Синий «Состава». Не из Open Food Facts — там своя зелёная палитра и свой логотип. */
export const BRAND = '#1C5A84';

const light = {
  background: '#F4F7F6',
  /** Фон карточек и панелей поверх background */
  surface: '#FFFFFF',
  /** Вторая ступень фона: строки списка внутри карточки, скелетоны */
  surfaceAlt: '#EDF2F0',
  text: '#13201B',
  muted: '#586761',
  border: '#D5DEDA',
  accent: BRAND,
  onAccent: '#FFFFFF',
  danger: '#BF3328',
  warning: '#8A5B00',
  success: '#1E6B39',
};

const dark: typeof light = {
  background: '#0D1311',
  surface: '#161E1B',
  surfaceAlt: '#1E2724',
  text: '#E1E9E5',
  muted: '#93A19B',
  border: '#27332E',
  accent: '#7AB4DC',
  onAccent: '#0D1311',
  danger: '#E36A5E',
  warning: '#E8B14C',
  success: '#6FC58C',
};

export type Palette = typeof light;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Светофор одинаков в обеих темах: это опорный знак, он не должен «плавать». */
export const RISK_COLORS: Record<Risk, { fill: string; onFill: string }> = {
  green: { fill: '#1E8E3E', onFill: '#FFFFFF' },
  yellow: { fill: '#F2A900', onFill: '#1B1B1B' },
  red: { fill: '#D93025', onFill: '#FFFFFF' },
  unknown: { fill: '#8A949A', onFill: '#FFFFFF' },
};

/** Вердикт «подходит ли вам» — тот же светофор, но своими словами (см. src/lib/fit.ts). */
export const FIT_COLORS = {
  ok: RISK_COLORS.green,
  caution: RISK_COLORS.yellow,
  avoid: RISK_COLORS.red,
  unknown: RISK_COLORS.unknown,
} as const;

/**
 * Nutri-Score — государственная маркировка Франции со своей шкалой цветов,
 * а не оформление какого-либо приложения. Показываем только если значение есть.
 */
export const NUTRISCORE_COLORS: Record<string, { fill: string; onFill: string }> = {
  a: { fill: '#038141', onFill: '#FFFFFF' },
  b: { fill: '#85BB2F', onFill: '#1B1B1B' },
  c: { fill: '#FECB02', onFill: '#1B1B1B' },
  d: { fill: '#EE8100', onFill: '#FFFFFF' },
  e: { fill: '#E63E11', onFill: '#FFFFFF' },
};

/** NOVA — научная классификация степени переработки, 1 (необработанное) … 4 (ультрапереработанное). */
export const NOVA_COLORS: Record<number, { fill: string; onFill: string }> = {
  1: { fill: '#00AA00', onFill: '#FFFFFF' },
  2: { fill: '#FFCC00', onFill: '#1B1B1B' },
  3: { fill: '#FF6600', onFill: '#FFFFFF' },
  4: { fill: '#FF0000', onFill: '#FFFFFF' },
};
