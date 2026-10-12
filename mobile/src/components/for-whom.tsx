import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { radius, spacing, usePalette } from '@/theme';

import { ThemedText } from './themed-text';

/**
 * «Для кого проверяем»: я или член семьи. Видно только когда семья заведена в профиле. Выбор общий
 * для всего приложения — следующая карточка проверится для того же человека.
 */
export function ForWhom() {
  const t = useT();
  const palette = usePalette();
  const { profile, setActiveMember } = useProfile();
  if (!profile.members.length) return null;

  const people = [{ id: null, name: t('forWhomMe') }, ...profile.members.map((m) => ({ id: m.id as string | null, name: m.name }))];

  return (
    <View style={styles.block}>
      <ThemedText variant="footnote" tone="muted" style={styles.label}>
        {t('forWhomTitle')}
      </ThemedText>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {people.map((person) => {
          const selected = profile.activeMember === person.id;
          return (
            <Pressable
              key={person.id ?? 'me'}
              onPress={() => setActiveMember(person.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={person.name}
              style={[
                styles.chip,
                selected
                  ? { backgroundColor: palette.accent, borderColor: palette.accent }
                  : { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Ionicons name={person.id ? 'people-outline' : 'person-outline'} size={16} color={selected ? palette.onAccent : palette.accentInk} />
              <ThemedText variant="subhead" color={selected ? palette.onAccent : palette.text} style={styles.name}>
                {person.name}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.xs },
  label: { fontWeight: '600' },
  chips: { gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  name: { fontWeight: '600' },
});
