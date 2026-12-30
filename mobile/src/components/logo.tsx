import { StyleSheet, Text, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { fontFor, usePalette, useScheme } from '@/theme';

/**
 * Знак AINA — щит с листом: защита и природа. Выбран пользователем 29.12.2026 по его картинке.
 * Сетка 100 × 112; иконку приложения рисует тем же знаком `scripts/make-icon.py` — меняешь здесь, меняй и там.
 */
const SHIELD = 'M50 5C38 14 24 18 9 19v34c0 26 16 43 41 54 25-11 41-28 41-54V19C76 18 62 14 50 5Z';

export function LogoMark({ size = 44 }: { size?: number }) {
  const dark = useScheme() === 'dark';
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={(size * 100) / 112} height={size} viewBox="0 0 100 112">
        <Path
          d={SHIELD}
          fill={dark ? 'none' : '#FFFFFF'}
          stroke={dark ? '#4CC79A' : '#0A6B4B'}
          strokeWidth={7}
          strokeLinejoin="round"
        />
        <G transform="translate(19 23) scale(0.62)">
          <Path d="M16 84C6 46 38 10 88 12 90 60 58 94 16 84Z" fill="#0E7A58" />
          <Path d="M24 76C16 50 38 22 74 18 48 30 32 50 24 76Z" fill="#4DBE93" />
          <Path d="M17 85C38 63 58 42 80 20" stroke="#FFFFFF" strokeWidth={6} strokeLinecap="round" fill="none" />
          <Path
            d="M36 64 34 44M52 48l0-19M40 63l20 1M55 48l20 0"
            stroke="#FFFFFF"
            strokeWidth={4}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      </Svg>
    </View>
  );
}

/** Знак и слово AINA рядом — шапка «Главной» и экран приветствия. */
export function Logo({ size = 48, tagline }: { size?: number; tagline?: string }) {
  const palette = usePalette();
  return (
    <View style={styles.row} accessible accessibilityRole="header" accessibilityLabel={tagline ? `AINA. ${tagline}` : 'AINA'}>
      <LogoMark size={size} />
      <View style={styles.texts}>
        <Text
          allowFontScaling={false}
          style={[styles.word, { color: palette.wordmark, fontSize: Math.round(size * 0.56), lineHeight: Math.round(size * 0.66) }]}
        >
          AINA
        </Text>
        {tagline ? (
          <Text maxFontSizeMultiplier={1.3} numberOfLines={2} style={[styles.tagline, { color: palette.muted }]}>
            {tagline}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  texts: { flexShrink: 1 },
  word: { letterSpacing: 0.5, ...fontFor('800', 'display') },
  tagline: { fontSize: 12, lineHeight: 15, maxWidth: 150, ...fontFor('500') },
});
