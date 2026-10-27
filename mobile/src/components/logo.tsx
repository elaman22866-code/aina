import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { useSvgId } from '@/components/gradient';
import { fontFor, usePalette } from '@/theme';

/**
 * Знак AINA — лист: тёмный изумрудный снаружи, светлый лист внутри и белая прожилка между ними.
 * Лист — природа и здоровье, а «лист в листе» — то, что приложение показывает продукт изнутри.
 * Рисунок на сетке 100 × 100, поэтому один и тот же знак годится и для шапки, и для иконки.
 */
export function LogoMark({ size = 40 }: { size?: number }) {
  const palette = usePalette();
  const outer = useSvgId('logo-outer');
  const inner = useSvgId('logo-inner');
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <LinearGradient id={outer} x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#08523B" />
          <Stop offset="1" stopColor={palette.accent} />
        </LinearGradient>
        <LinearGradient id={inner} x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#2FA77B" />
          <Stop offset="1" stopColor="#7FD8B4" />
        </LinearGradient>
      </Defs>
      <Path d="M16 84 C 6 46 38 10 88 12 C 90 60 58 94 16 84 Z" fill={`url(#${outer})`} />
      <Path d="M24 76 C 16 50 38 22 74 18 C 48 30 32 50 24 76 Z" fill={`url(#${inner})`} />
      <Path d="M14 86 C 40 66 58 44 80 18" stroke="#FFFFFF" strokeWidth={4.5} strokeLinecap="round" fill="none" />
    </Svg>
    </View>
  );
}

/** Знак и слово AINA рядом — шапка «Главной» и экран приветствия. */
export function Logo({ size = 40, tagline }: { size?: number; tagline?: string }) {
  const palette = usePalette();
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={tagline ? `AINA. ${tagline}` : 'AINA'}>
      <LogoMark size={size} />
      <View>
        <Text
          allowFontScaling={false}
          style={[styles.word, { color: palette.accentInk, fontSize: Math.round(size * 0.78), lineHeight: Math.round(size * 0.9) }]}
        >
          AINA
        </Text>
        {tagline ? (
          <Text maxFontSizeMultiplier={1.4} style={[styles.tagline, { color: palette.muted }]}>
            {tagline}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { letterSpacing: 1.5, ...fontFor('800', 'display') },
  tagline: { fontSize: 14, ...fontFor('600') },
});
