import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Button, Card, SectionTitle, Segmented } from '@/components/ui';
import { ALLERGEN_CODES, type Lang, SERVER_ENABLED } from '@/constants';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { deleteAccount } from '@/lib/api';
import { wipeLocalData } from '@/lib/db';
import { dictionaryInfo } from '@/lib/dictionary';
import { IS_EXPO_GO } from '@/lib/runtime';
import { refreshDictionary } from '@/lib/sync';
import { getVisionKey, setVisionKey } from '@/lib/vision';
import { radius, spacing, usePalette } from '@/theme';

export function ProfileScreen() {
  const t = useT();
  const palette = usePalette();
  const { profile, setLang, toggleAllergen } = useProfile();
  const [dictionary, setDictionary] = useState<{ version: string; count: number } | null>(null);
  const [updating, setUpdating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [hasVisionKey, setHasVisionKey] = useState(false);
  const [visionDraft, setVisionDraft] = useState('');

  const loadDictionaryInfo = useCallback(async () => {
    setDictionary(await dictionaryInfo().catch(() => null));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [info, key] = await Promise.all([dictionaryInfo().catch(() => null), getVisionKey().catch(() => null)]);
      if (!alive) return;
      setDictionary(info);
      setHasVisionKey(!!key);
    })();
    return () => {
      alive = false;
    };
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

  async function saveVisionKey(value: string | null) {
    await setVisionKey(value);
    setHasVisionKey(!!value?.trim());
    setVisionDraft('');
  }

  function confirmDelete() {
    Alert.alert(t('deleteData'), SERVER_ENABLED ? t('deleteConfirm') : t('deleteConfirmLocal'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          if (SERVER_ENABLED) {
            try {
              await deleteAccount();
            } catch {
              // сервер недоступен — локальные данные всё равно удаляем
            }
          }
          await wipeLocalData();
        },
      },
    ]);
  }

  return (
    <ScrollView
      style={{ backgroundColor: palette.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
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

      {SERVER_ENABLED ? null : (
        <Card>
          <SectionTitle>{t('visionTitle')}</SectionTitle>
          {hasVisionKey ? (
            <>
              <Text style={{ color: palette.text }}>{t('visionActive')}</Text>
              <Button title={t('visionRemove')} variant="secondary" onPress={() => saveVisionKey(null)} />
            </>
          ) : (
            <>
              <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('visionHint')}</Text>
              <TextInput
                value={visionDraft}
                onChangeText={setVisionDraft}
                placeholder={t('visionPlaceholder')}
                placeholderTextColor={palette.muted}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                style={[styles.input, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface }]}
                accessibilityLabel={t('visionPlaceholder')}
              />
              <Button title={t('visionSave')} onPress={() => saveVisionKey(visionDraft)} disabled={!visionDraft.trim()} />
            </>
          )}
        </Card>
      )}

      <Card>
        <SectionTitle>{t('dictionary')}</SectionTitle>
        {dictionary ? (
          <Text style={{ color: palette.text }}>
            {t('dictionaryVersion', { version: dictionary.version, count: dictionary.count })}
          </Text>
        ) : null}
        {SERVER_ENABLED ? (
          <>
            {status ? <Text style={{ color: palette.muted }}>{status}</Text> : null}
            <Button title={t('dictionaryUpdate')} variant="secondary" onPress={updateDictionary} loading={updating} />
          </>
        ) : (
          <Text style={{ color: palette.muted }}>{t('dictionaryBundled')}</Text>
        )}
      </Card>

      <Card>
        <SectionTitle>{t('privacy')}</SectionTitle>
        <Text style={{ color: palette.muted, lineHeight: 20 }}>
          {SERVER_ENABLED ? t('privacyText') : t('privacyTextLocal')}
        </Text>
        {IS_EXPO_GO ? <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('privacyExpoGo')}</Text> : null}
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
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 16 },
});
