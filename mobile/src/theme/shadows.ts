import { Platform, type ViewStyle } from 'react-native';

/**
 * Тени. На Android тень рисует только `elevation`, на iOS — набор shadow*, поэтому значения
 * разведены по платформам. Тени «свежего» мира мягкие и широкие, с зеленоватым оттенком:
 * карточка будто лежит на светлом фоне, а не висит над ним. В тёмной теме тень почти не видна —
 * там карточку отделяет от фона цвет поверхности.
 */
export const shadows = {
  none: {} as ViewStyle,
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#1D3A1F',
      shadowOpacity: 0.07,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 2 },
    default: {},
  })!,
  /** Плавающее: центральная кнопка сканера, кнопки поверх фото товара. */
  float: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#1D3A1F',
      shadowOpacity: 0.22,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
    },
    android: { elevation: 8 },
    default: {},
  })!,
  /** Лист с подробностями поверх экрана — тень заметнее, чем у карточки. */
  sheet: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#000',
      shadowOpacity: 0.18,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: -4 },
    },
    android: { elevation: 12 },
    default: {},
  })!,
} as const;
