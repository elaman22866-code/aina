// Цвета приложения. Мир — тот же, что у дашборда реестра: яркий бирюзово-синий, прохладный
// светлый фон, градиентные шапки. Светофор оценки — отдельный слой со своим смыслом.
//
// Правило, которое нельзя нарушать: цвет никогда не единственный носитель смысла.
// Рядом со светофором всегда есть подпись — иначе приложение бесполезно для человека,
// который не различает красный и зелёный. Поэтому для украшения и навигации — только
// оттенки, которых нет в светофоре (бирюзовый, синий, фиолетовый, розовый): зелёный значок
// раздела читался бы как «хорошо», жёлтый — как «спорно».

import { useColorScheme } from 'react-native';

import type { Risk } from '@/constants';

/** Бирюзово-синий «Состава» — тот же, что в шапке реестра. Не из Open Food Facts. */
export const BRAND = '#00739E';

const light = {
  background: '#EEF4F8',
  /** Фон карточек и панелей поверх background */
  surface: '#FFFFFF',
  /** Вторая ступень фона: строки списка внутри карточки, скелетоны, нажатая строка */
  surfaceAlt: '#E7F1F7',
  text: '#0F1C2B',
  muted: '#55677A',
  border: '#D6E3EC',
  /** Действие и выбор. Белый текст на нём — 5,3 : 1, сам он как текст на фоне — 4,8 : 1 */
  accent: BRAND,
  /** Мягкая подложка выбранного: активная вкладка, подсказки ассистента */
  accentSoft: '#DCF1FA',
  onAccent: '#FFFFFF',
  danger: '#BF3328',
  warning: '#8A5B00',
  success: '#1E6B39',
  /** Шапки экранов: диагональный градиент и свечение в углу, как у реестра */
  heroFrom: '#005B8A',
  heroTo: '#0093B8',
  heroGlow: '#18B58F',
};

const dark: typeof light = {
  background: '#0B141D',
  surface: '#111E2A',
  surfaceAlt: '#172636',
  text: '#EEF5FB',
  muted: '#93A6BA',
  border: '#22364A',
  accent: '#35C2EB',
  accentSoft: '#0F3447',
  onAccent: '#04202E',
  danger: '#E36A5E',
  warning: '#E8B14C',
  success: '#6FC58C',
  heroFrom: '#063A55',
  heroTo: '#07617D',
  heroGlow: '#0B6B57',
};

export type Palette = typeof light;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Текст и значки на градиентной шапке — одинаковы в обеих темах: шапка всегда тёмная. */
export const HERO_INK = {
  text: '#FFFFFF',
  muted: 'rgba(255,255,255,0.86)',
  field: 'rgba(255,255,255,0.97)',
  fieldText: '#0F1C2B',
  fieldMuted: '#55677A',
  /** Полупрозрачные кнопки и переключатели поверх градиента */
  glass: 'rgba(255,255,255,0.16)',
  glassBorder: 'rgba(255,255,255,0.32)',
  /** Текст белой кнопки на градиенте (6,8 : 1) — один в обеих темах, ведь кнопка всегда белая */
  button: '#00618A',
} as const;

/**
 * Мягкие подложки светофора — для оценки «таблеткой» в списках: светлый фон и тёмная цифра
 * того же цвета (контраст ≥ 4,5 : 1). В тёмной теме — наоборот.
 */
const RISK_SOFT_LIGHT: Record<Risk, { soft: string; ink: string }> = {
  green: { soft: '#DDF3E3', ink: '#17733A' },
  yellow: { soft: '#FFF1CC', ink: '#7A5600' },
  red: { soft: '#FDE4E1', ink: '#B3261E' },
  unknown: { soft: '#E8EEF2', ink: '#55677A' },
};

const RISK_SOFT_DARK: Record<Risk, { soft: string; ink: string }> = {
  green: { soft: '#12301D', ink: '#7EDC9A' },
  yellow: { soft: '#3A2E0E', ink: '#FFD06B' },
  red: { soft: '#3D1A17', ink: '#FF8A80' },
  unknown: { soft: '#1E2A36', ink: '#93A6BA' },
};

export function useRiskSoft(): Record<Risk, { soft: string; ink: string }> {
  return useColorScheme() === 'dark' ? RISK_SOFT_DARK : RISK_SOFT_LIGHT;
}

export type Tint = 'teal' | 'blue' | 'violet' | 'pink';

/**
 * Оттенки значков разделов: подсказывают, где ты, и делают экраны ярче. Только не-светофорные
 * цвета (см. правило вверху файла). `ink` — значок, `soft` — подложка под ним.
 */
const TINTS_LIGHT: Record<Tint, { ink: string; soft: string }> = {
  teal: { ink: '#00799E', soft: '#DCF1FA' },
  blue: { ink: '#2A63C9', soft: '#E1EBFB' },
  violet: { ink: '#6B44C9', soft: '#ECE5FB' },
  pink: { ink: '#C23A72', soft: '#FBE4EE' },
};

const TINTS_DARK: Record<Tint, { ink: string; soft: string }> = {
  teal: { ink: '#5ED3F2', soft: '#0F3447' },
  blue: { ink: '#8DB4F5', soft: '#17294A' },
  violet: { ink: '#B9A2F5', soft: '#2A1F4A' },
  pink: { ink: '#F59AC0', soft: '#43172B' },
};

export function useTints(): Record<Tint, { ink: string; soft: string }> {
  return useColorScheme() === 'dark' ? TINTS_DARK : TINTS_LIGHT;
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
 * Буква на оранжевом D — тёмная: белая даёт 2,7 : 1, меньше порога 3 : 1 даже для крупного текста.
 */
export const NUTRISCORE_COLORS: Record<string, { fill: string; onFill: string }> = {
  a: { fill: '#038141', onFill: '#FFFFFF' },
  b: { fill: '#85BB2F', onFill: '#1B1B1B' },
  c: { fill: '#FECB02', onFill: '#1B1B1B' },
  d: { fill: '#EE8100', onFill: '#1B1B1B' },
  e: { fill: '#E63E11', onFill: '#FFFFFF' },
};

/**
 * NOVA — научная классификация степени переработки, 1 (необработанное) … 4 (ультрапереработанное).
 * Официальных цветов у NOVA нет, поэтому берём ступени Nutri-Score: две шкалы на одном экране — одно
 * семейство, без кислотных #FF0000. Контраст цифры на заливке — от 4,15 : 1.
 */
export const NOVA_COLORS: Record<number, { fill: string; onFill: string }> = {
  1: NUTRISCORE_COLORS.a,
  2: NUTRISCORE_COLORS.c,
  3: NUTRISCORE_COLORS.d,
  4: NUTRISCORE_COLORS.e,
};
