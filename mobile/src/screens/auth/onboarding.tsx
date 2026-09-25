import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, SectionTitle } from '@/components/ui';
import { ALLERGEN_CODES, AVOID_CODES, DIET_CODES } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { radius, spacing, usePalette } from '@/theme';

import { AuthScreen, Field } from './form';

/** Короткая настройка после регистрации: имя, аллергии, питание, чего избегать. */
export function OnboardingScreen() {
  const t = useT();
  const { profile, setDisplayName, setOnboarded, toggleAllergen, toggleDiet, toggleAvoid } = useProfile();
  const [name, setName] = useState(profile.displayName ?? '');

  function finish() {
    setDisplayName(name);
    setOnboarded(true);
    router.replace('/');
  }

  return (
    <AuthScreen title={t('onboardingTitle')} hint={t('onboardingHint')}>
      <Field label={t('yourName')} value={name} onChangeText={setName} autoCapitalize="words" autoComplete="name" />

      <SectionTitle>{t('myAllergens')}</SectionTitle>
      <Chips
        codes={ALLERGEN_CODES}
        selected={profile.allergens}
        label={(code) => t(`allergen_${code}`)}
        onToggle={toggleAllergen}
      />

      <SectionTitle>{t('diets')}</SectionTitle>
      <Chips codes={DIET_CODES} selected={profile.diets} label={(code) => t(`diet_${code}`)} onToggle={toggleDiet} />

      <SectionTitle>{t('avoid')}</SectionTitle>
      <Chips codes={AVOID_CODES} selected={profile.avoid} label={(code) => t(`avoid_${code}`)} onToggle={toggleAvoid} />

      <Button title={t('onboardingDone')} onPress={finish} />
      <Pressable accessibilityRole="button" onPress={finish} style={styles.skip}>
        <Text style={styles.skipText}>{t('onboardingSkip')}</Text>
      </Pressable>
    </AuthScreen>
  );
}

/** Список-переключатель: нажатие включает или выключает отметку. */
function Chips<T extends string>({
  codes,
  selected,
  label,
  onToggle,
}: {
  codes: readonly T[];
  selected: T[];
  label: (code: T) => string;
  onToggle: (code: T) => void;
}) {
  const palette = usePalette();
  return (
    <View style={styles.chips}>
      {codes.map((code) => {
        const active = selected.includes(code);
        return (
          <Pressable
            key={code}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: active }}
            accessibilityLabel={label(code)}
            onPress={() => onToggle(code)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? palette.accent : palette.surface,
                borderColor: active ? palette.accent : palette.border,
              },
            ]}
          >
            <Text style={{ color: active ? palette.onAccent : palette.text, fontSize: 15 }}>{label(code)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 44,
    justifyContent: 'center',
  },
  skip: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  skipText: { fontSize: 15, opacity: 0.7 },
});
