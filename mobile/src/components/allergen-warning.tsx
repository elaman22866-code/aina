import { StyleSheet, Text, View } from 'react-native';

import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { personalWarnings } from '@/lib/allergens';
import type { Allergens } from '@/lib/types';
import { fontFor, radius, spacing } from '@/theme';

import { Icon } from './icon';

/** Персональные предупреждения — отдельно от светофора: аллергия важнее общей оценки. */
export function AllergenWarning({ allergens }: { allergens: Allergens }) {
  const t = useT();
  const { checks } = useProfile();
  const { contains, mayContain } = personalWarnings(allergens, checks.allergens);
  if (!contains.length && !mayContain.length) return null;

  const names = (codes: string[]) => codes.map((c) => t(`allergen_${c}` as 'allergen_milk')).join(', ');

  return (
    <View style={styles.box} accessibilityRole="alert">
      {contains.length ? (
        <View style={styles.row}>
          <Icon name="alert" size={20} color="#FFFFFF" filled knockout="#5B2A86" style={styles.icon} />
          <Text style={[styles.strong, styles.grow]}>{t('personalWarning', { items: names(contains) })}</Text>
        </View>
      ) : null}
      {mayContain.length ? <Text style={styles.text}>{t('personalMayContain', { items: names(mayContain) })}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Фиолетовый не пересекается с красным/жёлтым/зелёным светофора.
  box: { backgroundColor: '#5B2A86', borderRadius: radius.md, padding: spacing.lg, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.sm },
  // Значок по первой строке текста, а не по центру многострочного абзаца.
  icon: { marginTop: 1 },
  grow: { flex: 1 },
  strong: { color: '#FFFFFF', fontSize: 17, ...fontFor('700') },
  text: { color: '#F1E6FA', fontSize: 15, ...fontFor('400') },
});
