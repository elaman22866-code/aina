import { useColorScheme } from 'react-native';

import type { Risk } from '@/constants';

const light = {
  background: '#F4F7F6',
  surface: '#FFFFFF',
  text: '#13201B',
  muted: '#586761',
  border: '#D5DEDA',
  accent: '#1C5A84',
  onAccent: '#FFFFFF',
  danger: '#BF3328',
};

const dark: typeof light = {
  background: '#0D1311',
  surface: '#161E1B',
  text: '#E1E9E5',
  muted: '#93A19B',
  border: '#27332E',
  accent: '#7AB4DC',
  onAccent: '#0D1311',
  danger: '#E36A5E',
};

export type Palette = typeof light;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

// Цвета светофора одинаковы в обеих темах и всегда дублируются подписью — не только цветом.
export const RISK_COLORS: Record<Risk, { fill: string; onFill: string }> = {
  green: { fill: '#1E8E3E', onFill: '#FFFFFF' },
  yellow: { fill: '#F2A900', onFill: '#1B1B1B' },
  red: { fill: '#D93025', onFill: '#FFFFFF' },
  unknown: { fill: '#8A949A', onFill: '#FFFFFF' },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 6, md: 12, lg: 20 };
