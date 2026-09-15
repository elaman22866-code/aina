import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Card, SectionTitle, Segmented } from '@/components/ui';
import { ALLERGEN_CODES, type Lang } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { deleteAccount } from '@/lib/api';
import { getMeta, wipeLocalData } from '@/lib/db';
import { refreshDictionary } from '@/lib/sync';
import { spacing, usePalette } from '@/theme';

export function ProfileScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile, setLang, toggleAllergen } = useProfile();
  const [dictionary, setDictionary] = useState<{ version: string; count: string } | null>(null);
  const [updating, setUpdating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  async function loadDictionaryInfo() {
    const [version, count] = await Promise.all([getMeta('dictionary_version'), getMeta('dictionary_count')]);
    setDictionary(version ? { version, count: count ?? '0' } : null);
  }

  useEffect(() => {
    loadDictionaryInfo();
  }, []);

  async function updateDictionary() {
    setUpdating(true);
    setStatus(null);
    try {
      await refreshDictionary();
      await loadDictionaryInfo();
      setStatus(t('dictionaryUpdated'));
    } catch {
      setStatus(t('networkError'));
    } finally {
      setUpdating(false);
    }
  }

  function confirmDelete() {
    Alert.alert(t('deleteData'), t('deleteConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount();
          } catch {
            // сервер недоступен — локальные данные всё равно удаляем
          }
          await wipeLocalData();
        },
      },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <Card>
        <SectionTitle>{t('language')}</SectionTitle>
        <View style={styles.langRow}>
          <Segmented<Lang>
            value={profile.lang}
            onChange={setLang}
            options={[
              { value: 'ru', label: 'Русский' },
              { value: 'kk', label: 'Қазақша' },
              { value: 'en', label: 'English' },
            ]}
          />
        </View>
      </Card>

      <Card>
        <SectionTitle>{t('myAllergens')}</SectionTitle>
        <Text style={{ color: palette.muted }}>{t('myAllergensHint')}</Text>
        {ALLERGEN_CODES.map((code) => (
          <View key={code} style={[styles.switchRow, { borderBottomColor: palette.border }]}>
            <Text style={[styles.switchLabel, { color: palette.text }]}>{t(`allergen_${code}`)}</Text>
            <Switch
              value={profile.allergens.includes(code)}
              onValueChange={() => toggleAllergen(code)}
              accessibilityLabel={t(`allergen_${code}`)}
            />
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle>{t('dictionary')}</SectionTitle>
        {dictionary ? (
          <Text style={{ color: palette.text }}>
            {t('dictionaryVersion', { version: dictionary.version, count: dictionary.count })}
          </Text>
        ) : null}
        {status ? <Text style={{ color: palette.muted }}>{status}</Text> : null}
        <Button title={t('dictionaryUpdate')} variant="secondary" onPress={updateDictionary} loading={updating} />
      </Card>

      <Card>
        <SectionTitle>{t('privacy')}</SectionTitle>
        <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('privacyText')}</Text>
        <Button title={t('deleteData')} variant="danger" onPress={confirmDelete} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  langRow: { alignItems: 'flex-start' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  switchLabel: { fontSize: 16 },
});
