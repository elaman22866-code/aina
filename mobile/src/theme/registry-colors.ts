// Цвета дашборда «Реестр нарушений». Данные — как в исходном дашборде (артефакт «Нарушения пищевой
// продукции 2025–2026»): золотой цвет выбора, свои цвета видов нарушений, категорий, годов и карты.
// «Хром» — фон, линии, акцент выбора и шапка — с 05.10.2026 из «свежего» мира приложения: кремово-мятный
// фон, зелёный акцент и глубокая зелёная шапка с белым текстом. Остальные экраны эти цвета не используют.

import { useColorScheme } from 'react-native';

const light = {
  background: '#F5F8F1',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F5EC',
  line: '#E1E9DA',
  lineStrong: '#C3D2B9',
  text: '#16241A',
  textAlt: '#3F5145',
  muted: '#5B6B60',
  accent: '#3B7F22',
  accentSoft: '#E4F1D8',
  accentInk: '#2F6A1A',
  gold: '#F2A900',
  goldSoft: '#FFF1C9',
  goldInk: '#8A5D00',
  danger: '#E0263F',
  dangerSoft: '#FDE2E6',
  good: '#12925A',
  goodSoft: '#DCF5E8',
  /** Виды нарушений по порядку VIOLATIONS: маркировка, физ.-хим., микробиология, безопасность, фальсификат */
  violations: ['#2A78D6', '#1BAF7A', '#EDA100', '#EB6834', '#E34948'],
  /** Категории продукции: цвет по номеру категории */
  categories: [
    '#2A78D6', '#EB6834', '#1BAF7A', '#EDA100', '#E87BA4', '#008300',
    '#4A3AA7', '#E34948', '#00A3C4', '#8C5A2B', '#7A8A9C', '#B04FC0',
  ],
  year2025: '#00A3C4',
  year2026: '#F2A900',
  /** Шапка: глубокий зелёный слева сверху (белый текст 7,8 : 1) уходит в сочный, в углу — лаймовое свечение */
  heroFrom: '#245C1B',
  heroTo: '#4D9A2F',
  heroGlow: '#A9D96E',
  /** Верхние полосы пяти карточек итогов, по порядку */
  kpi: ['#2A78D6', '#7A4FD6', '#E07A00', '#5B6B7E', '#E0263F'],
  mapEmpty: '#DFE8EF',
  mapLow: '#BFE9F2',
  mapHigh: '#08306B',
};

const dark: typeof light = {
  background: '#0F1712',
  surface: '#16211A',
  surfaceAlt: '#1D2B22',
  line: '#273A2E',
  lineStrong: '#3A5143',
  text: '#E9F2EB',
  textAlt: '#B6C7BB',
  muted: '#9DB1A4',
  accent: '#8CCF68',
  accentSoft: '#213A22',
  accentInk: '#8CCF68',
  gold: '#FFC233',
  goldSoft: '#3A2E0E',
  goldInk: '#FFD978',
  danger: '#FF5D73',
  dangerSoft: '#3D1520',
  good: '#3FD18B',
  goodSoft: '#0F3324',
  violations: ['#3987E5', '#199E70', '#C98500', '#D95926', '#E66767'],
  categories: [
    '#3987E5', '#D95926', '#199E70', '#C98500', '#D55181', '#1F9A1F',
    '#9085E9', '#E66767', '#27B7D6', '#B07A45', '#8196AB', '#C26FD1',
  ],
  year2025: '#27B7D6',
  year2026: '#FFC233',
  heroFrom: '#123A16',
  heroTo: '#2B5E1F',
  heroGlow: '#4E8A33',
  kpi: ['#5B9CF0', '#A88BF0', '#FFA43A', '#9FB1C4', '#FF5D73'],
  mapEmpty: '#1B2C3C',
  mapLow: '#15506B',
  mapHigh: '#7FE0FF',
};

/**
 * Шапка одинакова в обеих темах по устройству: белый текст на градиенте, светлые поля ввода,
 * тёмный текст на золотом. Поэтому эти цвета общие.
 */
export const REGISTRY_HERO = {
  text: '#FFFFFF',
  textMuted: 'rgba(255,255,255,0.8)',
  field: 'rgba(255,255,255,0.96)',
  /** Снятый фильтр («таблетка» с крестиком) */
  chip: 'rgba(255,255,255,0.95)',
  fieldText: '#16241A',
  fieldPlaceholder: '#5B6B60',
  segment: 'rgba(255,255,255,0.14)',
  segmentBorder: 'rgba(255,255,255,0.35)',
  /** Текст на золотом фоне — выбранный год, главная кнопка */
  onGold: '#241800',
} as const;

export type RegistryColors = typeof light;

export function useRegistryColors(): RegistryColors {
  return useColorScheme() === 'dark' ? dark : light;
}
