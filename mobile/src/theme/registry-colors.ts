// Цвета дашборда «Реестр нарушений». Данные — как в исходном дашборде (артефакт «Нарушения пищевой
// продукции 2025–2026»): золотой цвет выбора, свои цвета видов нарушений, категорий, годов и карты.
// «Хром» — фон, линии, акцент выбора и шапка — с 05.10.2026 из «свежего» мира приложения: кремово-мятный
// фон, зелёный акцент и глубокая зелёная шапка с белым текстом. Остальные экраны эти цвета не используют.

import { useColorScheme } from 'react-native';

const light = {
  background: '#F8FAF9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEF5F1',
  line: '#E1EAE5',
  lineStrong: '#BFD3C9',
  text: '#263238',
  textAlt: '#3E4F4A',
  muted: '#5C6B66',
  accent: '#0E7A58',
  accentSoft: '#DDF3E8',
  accentInk: '#0A5C42',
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
  heroFrom: '#08523B',
  heroTo: '#12936B',
  heroGlow: '#7FD8B4',
  /** Верхние полосы пяти карточек итогов, по порядку */
  kpi: ['#2A78D6', '#7A4FD6', '#E07A00', '#5B6B7E', '#E0263F'],
  mapEmpty: '#DFE8EF',
  mapLow: '#BFE9F2',
  mapHigh: '#08306B',
};

const dark: typeof light = {
  background: '#0E1513',
  surface: '#16201D',
  surfaceAlt: '#1C2A26',
  line: '#26362F',
  lineStrong: '#3A5148',
  text: '#E8F1ED',
  textAlt: '#B6C7BF',
  muted: '#9BB0A8',
  accent: '#4CC79A',
  accentSoft: '#123A2D',
  accentInk: '#6FDDB2',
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
  heroFrom: '#0B3A2B',
  heroTo: '#145E46',
  heroGlow: '#2F8A68',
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
