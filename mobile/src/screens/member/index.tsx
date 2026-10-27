import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Chips } from '@/components/chips';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, CenteredState, SectionTitle } from '@/components/ui';
import { ALLERGEN_CODES, AVOID_CODES, DIET_CODES } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { fontFor, radius, spacing, usePalette } from '@/theme';

/**
 * Член семьи: имя, аллергии, питание и «чего избегать» — те же отметки, что и свои в профиле.
 * «Проверять для …» переключает карточки товаров на его отметки.
 */
export function MemberScreen({ id }: { id: string }) {
  const t = useT();
  const palette = usePalette();
  const { profile, renameMember, removeMember, setActiveMember, toggleMemberAllergen, toggleMemberDiet, toggleMemberAvoid } = useProfile();
  const member = profile.members.find((m) => m.id === id);
  const [name, setName] = useState(member?.name ?? '');

  if (!member) {
    return (
      <CenteredState title={t('memberGone')}>
        <Button title={t('back')} onPress={() => router.back()} />
      </CenteredState>
    );
  }

  const active = profile.activeMember === member.id;

  const confirmRemove = () =>
    Alert.alert(t('memberRemove'), t('memberRemoveConfirm', { name: member.name }), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          removeMember(member.id);
          router.back();
        },
      },
    ]);

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: member.name }} />

      <Card>
        <SectionTitle icon="person-outline" tint="blue">
          {t('memberName')}
        </SectionTitle>
        <TextInput
          value={name}
          onChangeText={setName}
          onEndEditing={() => renameMember(member.id, name)}
          onBlur={() => renameMember(member.id, name)}
          autoCapitalize="words"
          maxLength={40}
          accessibilityLabel={t('memberName')}
          style={[styles.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface }]}
        />
        <Button
          title={active ? t('memberCheckingNow', { name: member.name }) : t('memberCheckFor', { name: member.name })}
          variant={active ? 'secondary' : 'primary'}
          onPress={() => setActiveMember(active ? null : member.id)}
        />
        {active ? (
          <ThemedText variant="footnote" tone="muted">
            {t('memberCheckingHint')}
          </ThemedText>
        ) : null}
      </Card>

      <Card>
        <SectionTitle icon="medkit-outline" tint="pink">
          {t('myAllergens')}
        </SectionTitle>
        <Chips codes={ALLERGEN_CODES} selected={member.allergens} label={(code) => t(`allergen_${code}`)} onToggle={(code) => toggleMemberAllergen(member.id, code)} />
      </Card>

      <Card>
        <SectionTitle icon="restaurant-outline" tint="teal">
          {t('diets')}
        </SectionTitle>
        <Chips codes={DIET_CODES} selected={member.diets} label={(code) => t(`diet_${code}`)} onToggle={(code) => toggleMemberDiet(member.id, code)} />
      </Card>

      <Card>
        <SectionTitle icon="remove-circle-outline" tint="violet">
          {t('avoid')}
        </SectionTitle>
        <Chips codes={AVOID_CODES} selected={member.avoid} label={(code) => t(`avoid_${code}`)} onToggle={(code) => toggleMemberAvoid(member.id, code)} />
      </Card>

      <View style={styles.footer}>
        <Button title={t('memberRemove')} variant="danger" onPress={confirmRemove} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 16, ...fontFor('400') },
  footer: { paddingTop: spacing.sm },
});
