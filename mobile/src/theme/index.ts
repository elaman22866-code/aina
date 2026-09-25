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
  usePalette,
} from './colors';
export { motion } from './motion';
export { radius } from './radius';
export { shadows } from './shadows';
export { spacing, TOUCH_TARGET } from './spacing';
export { type TextVariant, typography } from './typography';
