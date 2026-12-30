// Цвета приложения. Облик с 29.12.2026 — по картинке пользователя: светлый мятный верх экранов, белые карточки,
// глубокий изумруд бренда #0E7A58 и зелёный градиент главных кнопок. Красный — только опасность и экстренные
// действия (103, 112), оранжевый — «внимание». Тёмная тема — те же роли на тёмно-зелёном.
// Светофор оценки — отдельный слой со своим смыслом и своими цветами.
//
// Правило, которое нельзя нарушать: цвет никогда не единственный носитель смысла.
// Рядом со светофором всегда есть слово или число — иначе приложение бесполезно для человека,
// который не различает красный и зелёный. Зелёный бренд — цвет действий (кнопки, выбранная
// вкладка, ссылки), а не оценки: вердикт товара всегда подписан и стоит в своей плашке.
// Значки разделов и украшения — только не-светофорные оттенки (бирюзовый, синий, фиолетовый,
// розовый): зелёный или жёлтый значок раздела читался бы как «хорошо» или «спорно».


import type { Risk } from '@/constants';
import { useScheme } from './scheme';

/** Изумрудный AINA. Белый текст на нём — 5,4 : 1, сам он как текст на фоне — 5,2 : 1. */
export const BRAND = '#0E7A58';

const light = {
  background: '#F5FAF8',
  /** Фон карточек и панелей поверх background */
  surface: '#FFFFFF',
  /** Вторая ступень фона: нажатая строка, дорожка переключателя, скелетоны */
  surfaceAlt: '#ECF5F0',
  /** Графит: основной текст (13,8 : 1 на фоне) */
  text: '#10231C',
  muted: '#5A6B64',
  border: '#E1ECE6',
  /** Действие и выбор: кнопки, выбранная вкладка, ссылки */
  accent: BRAND,
  /** Мягкая мятная подложка выбранного: чипы, «таблетка» вкладки, подсказки */
  accentSoft: '#D9F2E5',
  /** Текст и значки на accentSoft (6,1 : 1) */
  accentInk: '#0A5C42',
  onAccent: '#FFFFFF',
  /** Кнопки «опасно» и «вызвать 103»: белый текст на нём — 4,8 : 1 (макетный #EF4444 дал бы 3,8) */
  danger: '#C4202D',
  /** Фон экстренных кнопок «Вызвать 103 / 112» под белый текст — один в обеих темах: тёмный `danger` светлый */
  emergency: '#C4202D',
  dangerSoft: '#FCE4E5',
  dangerInk: '#A81722',
  warning: '#8A4B00',
  /** «Внимание, важное» — оранжевый макета; как фон только с тёмным текстом attentionInk */
  attention: '#FF8500',
  attentionSoft: '#FFE8D2',
  attentionInk: '#8F4400',
  success: '#0F6B4D',
  /** Бежевое тепло макета: подложки советов и сцен */
  beige: '#F8EFE6',
  /** Верх экрана: светлая мята сверху вниз растворяется в фоне */
  heroFrom: '#DFF4EA',
  heroTo: '#F5FAF8',
  /** «Стекло» — полупрозрачные карточки и кнопки поверх пастели */
  glass: 'rgba(255,255,255,0.72)',
  glassBorder: 'rgba(255,255,255,0.95)',
  /**
   * Подложка под фото товара: «блюдо» на сцене карточки и плитка в списках. Фото магазинов почти всегда
   * на чисто белом фоне — на любой другой подложке (а в тёмной теме особенно) их белый квадрат виден
   * и фото выглядит вырезанной наклейкой. Поэтому под фото белый в обеих темах; без фото — обычный фон.
   */
  photoBackdrop: '#FFFFFF',
  /** Слово AINA в логотипе */
  wordmark: '#0A6B4B',
  /** Фирменная заливка главных кнопок и баннеров (BrandGradient); белый текст — от 4,9 : 1 в обеих темах */
  buttonFrom: '#0F8059',
  buttonTo: '#07573B',
  onButton: '#FFFFFF',
  /** Голубая карточка — вторая рядом с мятной (претензия продавцу) */
  blueSoft: '#DCEDFC',
  blueInk: '#1A5FAD',
  /** Подсветка спорных слов в составе; рядом всегда есть подпись, цвет не единственный */
  highlight: '#FFE9A8',
};

const dark: typeof light = {
  background: '#0E1513',
  surface: '#16201D',
  surfaceAlt: '#1C2A26',
  text: '#E8F1ED',
  muted: '#9BB0A7',
  border: '#26362F',
  accent: '#4CC79A',
  accentSoft: '#123A2D',
  accentInk: '#6FDDB2',
  onAccent: '#06241A',
  danger: '#F07167',
  emergency: '#C4202D',
  dangerSoft: '#3B1A18',
  dangerInk: '#FF8A80',
  warning: '#E8B14C',
  attention: '#FFA14A',
  attentionSoft: '#3A2410',
  attentionInk: '#FFB870',
  success: '#5FD3A6',
  beige: '#2A241E',
  heroFrom: '#123329',
  heroTo: '#0E1513',
  glass: 'rgba(22,32,29,0.72)',
  glassBorder: 'rgba(255,255,255,0.08)',
  photoBackdrop: '#FFFFFF',
  wordmark: '#6FDDB2',
  buttonFrom: '#0F8059',
  buttonTo: '#0A6B4B',
  onButton: '#FFFFFF',
  blueSoft: '#16293D',
  blueInk: '#8DBDF5',
  highlight: '#55430F',
};

export type Palette = typeof light;

export function usePalette(): Palette {
  return useScheme() === 'dark' ? dark : light;
}

/**
 * Мягкие подложки светофора — для оценки «таблеткой» в списках и для плашки вердикта:
 * светлый фон и тёмная надпись того же цвета (контраст ≥ 4,5 : 1). В тёмной теме — наоборот.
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
  return useScheme() === 'dark' ? RISK_SOFT_DARK : RISK_SOFT_LIGHT;
}

export type Tint = 'teal' | 'blue' | 'violet' | 'pink';

/**
 * Оттенки значков разделов, плиток БЖУ и долей диаграмм. Только не-светофорные цвета
 * (см. правило вверху файла). `ink` — значок и надпись (≥ 4,6 : 1 на `soft`), `soft` — подложка.
 */
const TINTS_LIGHT: Record<Tint, { ink: string; soft: string }> = {
  teal: { ink: '#0B6E73', soft: '#DCF2F0' },
  blue: { ink: '#2D64C8', soft: '#E2EBFA' },
  violet: { ink: '#6D45C6', soft: '#ECE5FA' },
  pink: { ink: '#AD3263', soft: '#FAE4ED' },
};

const TINTS_DARK: Record<Tint, { ink: string; soft: string }> = {
  teal: { ink: '#6FD6D0', soft: '#173A3A' },
  blue: { ink: '#8DB4F5', soft: '#1B2A45' },
  violet: { ink: '#B9A2F5', soft: '#2A1F4A' },
  pink: { ink: '#F59AC0', soft: '#43172B' },
};

export function useTints(): Record<Tint, { ink: string; soft: string }> {
  return useScheme() === 'dark' ? TINTS_DARK : TINTS_LIGHT;
}

export type Macro = 'proteins' | 'fat' | 'carbohydrates';

/**
 * Цвета белков, жиров и углеводов — доли пончика «Откуда калории» и точки плиток БЖУ. Один оттенок
 * на одно вещество во всём приложении. Подобраны расчётом: при протанопии, дейтеранопии и тританопии
 * любые две доли отличаются на ΔE ≥ 13 (OKLab), на фоне карточки — ≥ 3 : 1. Рядом всегда подпись
 * и проценты, цвет не единственный носитель.
 */
const MACRO_LIGHT: Record<Macro, string> = { proteins: '#2D64C8', fat: '#AD3263', carbohydrates: '#26A69A' };
const MACRO_DARK: Record<Macro, string> = { proteins: '#5B8CEB', fat: '#E0558E', carbohydrates: '#8FEBDF' };

export function useMacroColors(): Record<Macro, string> {
  return useScheme() === 'dark' ? MACRO_DARK : MACRO_LIGHT;
}

/** Светофор одинаков в обеих темах: это опорный знак, он не должен «плавать». */
export const RISK_COLORS: Record<Risk, { fill: string; onFill: string }> = {
  green: { fill: '#1E8E3E', onFill: '#FFFFFF' },
  yellow: { fill: '#F2B600', onFill: '#1B1B1B' },
  red: { fill: '#D32F2F', onFill: '#FFFFFF' },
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
