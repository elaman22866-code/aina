import { Platform, type ViewStyle } from 'react-native';

/**
 * Тень карточки. На Android тень рисует только `elevation`, на iOS — набор shadow*,
 * поэтому значения разведены по платформам. В тёмной теме тень почти не видна —
 * там карточку отделяет от фона цвет поверхности, а не тень.
 */
export const shadows = {
  none: {} as ViewStyle,
  card: Platform.select<ViewStyle>({
    ios: {
      shadowColor: '#000',
      shadowOpacity: 0.08,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
    },
    android: { elevation: 2 },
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
