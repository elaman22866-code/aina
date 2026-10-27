import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { fontFor } from '@/theme';

import { Chips } from '@/components/chips';
import { Button, SectionTitle } from '@/components/ui';
import { ALLERGEN_CODES, AVOID_CODES, DIET_CODES } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';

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
    <AuthScreen title={t('onboardingTitle')} hint={t('onboardingHint')} art="onboarding">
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

const styles = StyleSheet.create({
  skip: { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
  skipText: { fontSize: 15, opacity: 0.7, ...fontFor('400') },
});
