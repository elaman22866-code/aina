// Цвета дашборда «Реестр нарушений». Перенесены из исходного дашборда (артефакт «Нарушения
// пищевой продукции 2025–2026») как есть, для светлой и тёмной темы: сине-бирюзовая шапка,
// золотой цвет выбора, свои цвета видов нарушений и категорий. Остальные экраны их не используют.

import { useColorScheme } from 'react-native';

const light = {
  background: '#EEF4F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F6FA',
  line: '#DCE6EE',
  lineStrong: '#B9CAD8',
  text: '#0F1C2B',
  textAlt: '#43546A',
  muted: '#7A8A9C',
  accent: '#0087B8',
  accentSoft: '#DCF1FA',
  accentInk: '#005F82',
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
  heroFrom: '#006D9C',
  heroTo: '#00A3C4',
  heroGlow: '#18B58F',
  /** Верхние полосы пяти карточек итогов, по порядку */
  kpi: ['#2A78D6', '#7A4FD6', '#E07A00', '#5B6B7E', '#E0263F'],
  mapEmpty: '#DFE8EF',
  mapLow: '#BFE9F2',
  mapHigh: '#08306B',
};

const dark: typeof light = {
  background: '#0B141D',
  surface: '#111E2A',
  surfaceAlt: '#172636',
  line: '#213447',
  lineStrong: '#33495F',
  text: '#EEF5FB',
  textAlt: '#B3C3D3',
  muted: '#7F93A8',
  accent: '#35C2EB',
  accentSoft: '#0F3447',
  accentInk: '#8FDCF5',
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
  heroFrom: '#063A55',
  heroTo: '#075E78',
  heroGlow: '#0B6B57',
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
  fieldText: '#0F1C2B',
  fieldPlaceholder: '#7A8A9C',
  segment: 'rgba(255,255,255,0.14)',
  segmentBorder: 'rgba(255,255,255,0.35)',
  /** Текст на золотом фоне — выбранный год, главная кнопка */
  onGold: '#241800',
} as const;

export type RegistryColors = typeof light;

export function useRegistryColors(): RegistryColors {
  return useColorScheme() === 'dark' ? dark : light;
}
