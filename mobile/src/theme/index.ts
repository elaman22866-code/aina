// Единственная точка входа темы: экраны импортируют только отсюда (`@/theme`).
// Старые имена (usePalette, spacing, radius, RISK_COLORS) сохранены — экраны,
// написанные до разделения темы на файлы, продолжают работать без правок.

export {
  BRAND,
  FIT_COLORS,
  NOVA_COLORS,
  NUTRISCORE_COLORS,
  type Palette,
  RISK_COLORS,
  type Tint,
  useMacroColors,
  usePalette,
  useRiskSoft,
  useTints,
} from './colors';
export { mixColors } from './mix';
export { motion, springs } from './motion';
export { radius } from './radius';
export { REGISTRY_HERO, type RegistryColors, useRegistryColors } from './registry-colors';
export { shadows } from './shadows';
export { spacing, TOUCH_TARGET } from './spacing';
export { FONT_FILES, fontFor, roleOf, type TextVariant, typography } from './typography';
export {
  loadThemePreference,
  type Scheme,
  setThemePreference,
  type ThemePreference,
  useScheme,
  useThemePreference,
} from './scheme';
