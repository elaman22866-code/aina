import { StyleSheet, Text, type TextProps } from 'react-native';

import { fontFor, roleOf, type TextVariant, typography, usePalette } from '@/theme';

type Tone = 'default' | 'muted' | 'accent' | 'danger' | 'success';

/**
 * Текст приложения. Размер берётся только из шкалы (`variant`), цвет — только из палитры (`tone`),
 * поэтому экраны не расходятся в случайные оттенки и полуразмеры.
 *
 * `maxFontSizeMultiplier` приходит из шкалы: основной текст растёт вместе с системным шрифтом
 * без ограничения, а заголовки придерживаются — иначе на максимальном шрифте заголовок
 * занимает весь экран и до содержимого не доскроллить.
 */
export function ThemedText({
  variant = 'body',
  tone = 'default',
  color,
  style,
  ...props
}: TextProps & { variant?: TextVariant; tone?: Tone; color?: string }) {
  const palette = usePalette();
  const { maxScale, ...typeStyle } = typography[variant];
  const tones: Record<Tone, string> = {
    default: palette.text,
    muted: palette.muted,
    accent: palette.accent,
    danger: palette.danger,
    success: palette.success,
  };
  // Экран задал свой вес (`fontWeight: '600'`) — берём файл этого начертания, а не «жирним» обычный.
  const ownWeight = StyleSheet.flatten(style)?.fontWeight;
  const weightFont = ownWeight && ownWeight !== 'normal' ? fontFor(ownWeight, roleOf(variant)) : null;
  return (
    <Text
      maxFontSizeMultiplier={maxScale}
      style={[typeStyle, { color: color ?? tones[tone] }, variant === 'section' && SECTION_CASE, style, weightFont]}
      {...props}
    />
  );
}

// textTransform вынесен из шкалы: это оформление подписи раздела, а не размер.
const SECTION_CASE = { textTransform: 'uppercase' } as const;
