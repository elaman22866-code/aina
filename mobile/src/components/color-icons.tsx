import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

/**
 * Цветные значки разделов «Главной» (макет пользователя, 12.2026). Цвета свои у каждого раздела и одинаковы
 * в обеих темах: это опознавательные знаки, а не оценка. Рядом всегда подпись, поэтому для диктора они скрыты.
 */
function Hidden({ children }: { children: ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </View>
  );
}

/** Звезда с полумесяцем — раздел HALAL. */
export function HalalBadge({ size = 40 }: { size?: number }) {
  return (
    <Hidden>
      <Svg width={size} height={size} viewBox="0 0 40 40">
        <Rect x={6} y={6} width={28} height={28} rx={3} fill="#0E7A58" />
        <G transform="rotate(45 20 20)">
          <Rect x={6} y={6} width={28} height={28} rx={3} fill="#0E7A58" />
        </G>
        <Circle cx={20} cy={20} r={11.5} stroke="#FFFFFF" strokeWidth={1.4} fill="none" />
        <Path d="M23.8 13.6a7.2 7.2 0 1 0 0 12.8 6.4 6.4 0 1 1 0-12.8Z" fill="#FFFFFF" />
        <Circle cx={24.5} cy={20} r={1.7} fill="#FFFFFF" />
      </Svg>
    </Hidden>
  );
}

/** Крест помощи — AINA Care. */
export function CareBadge({ size = 38 }: { size?: number }) {
  return (
    <Hidden>
      <Svg width={size} height={size} viewBox="0 0 34 34">
        <Circle cx={17} cy={17} r={15.5} fill="#D93A44" />
        <Path d="M14 9h6v5h5v6h-5v5h-6v-5H9v-6h5z" fill="#FFFFFF" />
      </Svg>
    </Hidden>
  );
}

/** Треугольник с восклицательным знаком — реестр нарушений. */
export function RegistryBadge({ size = 38 }: { size?: number }) {
  return (
    <Hidden>
      <Svg width={size} height={size} viewBox="0 0 34 34">
        <Path
          d="M14.4 5.3a3 3 0 0 1 5.2 0l11.3 19.6a3 3 0 0 1-2.6 4.6H5.7a3 3 0 0 1-2.6-4.6Z"
          fill="#E08A00"
        />
        <Path d="M17 12.5v7.5M17 24.2v.1" stroke="#FFFFFF" strokeWidth={3.2} strokeLinecap="round" />
      </Svg>
    </Hidden>
  );
}

/** Робот — ИИ-помощник. */
export function RobotBadge({ size = 40 }: { size?: number }) {
  return (
    <Hidden>
      <Svg width={size} height={size} viewBox="0 0 36 34">
        <Path d="M18 3v5" stroke="#1E7FD6" strokeWidth={2.6} strokeLinecap="round" />
        <Circle cx={18} cy={3.5} r={2.5} fill="#1E7FD6" />
        <Rect x={2} y={15} width={5} height={9} rx={2.5} fill="#1E7FD6" />
        <Rect x={29} y={15} width={5} height={9} rx={2.5} fill="#1E7FD6" />
        <Rect x={5.5} y={8} width={25} height={21} rx={8} fill="#2F95EE" />
        <Rect x={9.5} y={12.5} width={17} height={12} rx={6} fill="#FFFFFF" />
        <Circle cx={14.5} cy={18} r={1.9} fill="#1E5FA8" />
        <Circle cx={21.5} cy={18} r={1.9} fill="#1E5FA8" />
      </Svg>
    </Hidden>
  );
}

/** Штрихкод в рамке — главное действие: карточка «Сканировать продукт» и кнопка сканера внизу. */
export function ScanGlyph({ size = 34, color }: { size?: number; color: string }) {
  return (
    <Hidden>
      <Svg width={size} height={(size * 48) / 60} viewBox="0 0 60 48" fill="none">
        <Path
          d="M3 13V8a5 5 0 0 1 5-5h6M46 3h6a5 5 0 0 1 5 5v5M57 35v5a5 5 0 0 1-5 5h-6M14 45H8a5 5 0 0 1-5-5v-5"
          stroke={color}
          strokeWidth={3.5}
          strokeLinecap="round"
        />
        <Path d="M15.5 13v22M27.5 13v22M39 13v22" stroke={color} strokeWidth={3} />
        <Path d="M20 13v22M23.3 13v22M31.5 13v22M35 13v22M44 13v22" stroke={color} strokeWidth={1.8} />
      </Svg>
    </Hidden>
  );
}
