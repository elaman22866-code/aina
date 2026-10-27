import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { HeroStat, ScreenHero } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle, Segmented } from '@/components/ui';
import { ALLERGEN_CODES, AVOID_CODES, DIET_CODES, type Lang, SERVER_ENABLED } from '@/constants';
import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { deleteAccount } from '@/lib/api';
import { deleteAllIncidents } from '@/lib/care/store';
import { kaspiStatus } from '@/lib/integrations/kaspi';
import { wipeCloudData } from '@/lib/cloud';
import { listScans, wipeLocalData } from '@/lib/db';
import { dictionaryInfo } from '@/lib/dictionary';
import { listFavorites } from '@/lib/favorites';
import { latestPerProduct } from '@/lib/history';
import { IS_EXPO_GO } from '@/lib/runtime';
import { refreshDictionary } from '@/lib/sync';
import { getVisionKey, setVisionKey } from '@/lib/vision';
import { fontFor, radius, spacing, usePalette, setThemePreference, type ThemePreference, useThemePreference } from '@/theme';

export function ProfileScreen() {
  const themePreference = useThemePreference();
  const t = useT();
  const palette = usePalette();
  const { profile, setLang, toggleAllergen, toggleDiet, toggleAvoid, addMember } = useProfile();
  const [memberDraft, setMemberDraft] = useState('');
  const { enabled: accountsEnabled, session, userId, signOut } = useAuth();
  const [dictionary, setDictionary] = useState<{ version: string; count: number } | null>(null);
  const [updating, setUpdating] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [hasVisionKey, setHasVisionKey] = useState(false);
  const [visionDraft, setVisionDraft] = useState('');
  const [stats, setStats] = useState({ history: 0, favorites: 0 });

  // Сводка в шапке пересчитывается при каждом заходе на вкладку: сканы и избранное меняются на других экранах.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      Promise.all([listScans().catch(() => []), listFavorites().catch(() => [])]).then(([scans, favorites]) => {
        if (alive) setStats({ history: latestPerProduct(scans).length, favorites: favorites.length });
      });
      return () => {
        alive = false;
      };
    }, []),
  );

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

  function deleteConfirmText() {
    if (userId) return t('deleteConfirmCloud');
    return SERVER_ENABLED ? t('deleteConfirm') : t('deleteConfirmLocal');
  }

  function confirmDelete() {
    Alert.alert(t('deleteData'), deleteConfirmText(), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          // Облако и сервер могут быть недоступны — телефон чистим в любом случае.
          if (userId) await wipeCloudData(userId).catch(() => {});
          if (SERVER_ENABLED) await deleteAccount().catch(() => {});
          await wipeLocalData();
          await deleteAllIncidents().catch(() => {});
        },
      },
    ]);
  }

  const name = profile.displayName?.trim() || (session ? null : t('profileGuestName'));
  const initial = profile.displayName?.trim()[0]?.toUpperCase();

  return (
    <ScrollView style={{ backgroundColor: palette.background }} keyboardShouldPersistTaps="handled">
      <ScreenHero title={t('tabProfile')} subtitle={t('heroProfileSubtitle')}>
        {/* Кто вы — как карточка пользователя в образце: аватар, имя, почта. Без аккаунта — «Гость». */}
        {accountsEnabled ? (
          <View style={styles.who}>
            <View style={[styles.avatar, { backgroundColor: palette.surface, borderColor: palette.glassBorder }]}>
              {initial ? (
                <ThemedText variant="title2" color={palette.accentInk}>
                  {initial}
                </ThemedText>
              ) : (
                <Icon name="person" size={28} color={palette.accentInk} />
              )}
            </View>
            <View style={styles.whoText}>
              {name ? (
                <ThemedText variant="headline" numberOfLines={1}>
                  {name}
                </ThemedText>
              ) : null}
              {/* Почта — только у вошедших; гостю всё объясняет карточка «Аккаунт» ниже. */}
              {session?.user.email ? (
                <ThemedText variant="footnote" tone="muted" numberOfLines={1}>
                  {session.user.email}
                </ThemedText>
              ) : null}
            </View>
          </View>
        ) : null}
        <View style={styles.stats}>
          <HeroStat icon="time-outline" value={stats.history} label={t('listsScans')} />
          <HeroStat icon="heart-outline" value={stats.favorites} label={t('listsFavorites')} />
          <HeroStat
            icon="options-outline"
            value={profile.allergens.length + profile.diets.length + profile.avoid.length}
            label={t('profileStatMarks')}
          />
        </View>
      </ScreenHero>
      <View style={styles.content}>
        {accountsEnabled ? (
          <Card>
            <SectionTitle icon="person-outline" tint="blue">
              {t('account')}
            </SectionTitle>
            {session ? (
              <>
                {profile.displayName ? (
                  <Text style={[styles.switchLabel, { color: palette.text }]}>{profile.displayName}</Text>
                ) : null}
                <Text style={{ color: palette.muted }}>{session.user.email}</Text>
                <Button title={t('signOut')} variant="secondary" onPress={signOut} />
              </>
            ) : (
              <>
                <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('accountGuest')}</Text>
                <Button title={t('signInTitle')} onPress={() => router.push('/welcome')} />
              </>
            )}
          </Card>
        ) : null}

        <Card>
          <SectionTitle icon="language-outline" tint="teal">
            {t('language')}
          </SectionTitle>
          <Segmented<Lang>
            tone="surface"
            value={profile.lang}
            onChange={setLang}
            options={[
              { value: 'ru', label: 'Русский' },
              { value: 'kk', label: 'Қазақша' },
              { value: 'en', label: 'English' },
            ]}
          />
        </Card>

        <Card>
          <SectionTitle icon="contrast-outline" tint="violet">
            {t('themeTitle')}
          </SectionTitle>
          <Segmented<ThemePreference>
            tone="surface"
            value={themePreference}
            onChange={setThemePreference}
            options={[
              { value: 'system', label: t('themeSystem') },
              { value: 'light', label: t('themeLight') },
              { value: 'dark', label: t('themeDark') },
            ]}
          />
        </Card>

        <Card>
          <SectionTitle icon="medkit-outline" tint="pink">
            {t('myAllergens')}
          </SectionTitle>
          <Text style={{ color: palette.muted }}>{t('myAllergensHint')}</Text>
          {ALLERGEN_CODES.map((code) => (
            <SwitchRow
              key={code}
              label={t(`allergen_${code}`)}
              value={profile.allergens.includes(code)}
              onToggle={() => toggleAllergen(code)}
            />
          ))}
        </Card>

        <Card>
          <SectionTitle icon="restaurant-outline" tint="teal">
            {t('diets')}
          </SectionTitle>
          {DIET_CODES.map((code) => (
            <SwitchRow
              key={code}
              label={t(`diet_${code}`)}
              value={profile.diets.includes(code)}
              onToggle={() => toggleDiet(code)}
            />
          ))}
        </Card>

        <Card>
          <SectionTitle icon="remove-circle-outline" tint="violet">
            {t('avoid')}
          </SectionTitle>
          <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('avoidHint')}</Text>
          {AVOID_CODES.map((code) => (
            <SwitchRow
              key={code}
              label={t(`avoid_${code}`)}
              value={profile.avoid.includes(code)}
              onToggle={() => toggleAvoid(code)}
            />
          ))}
        </Card>

        <Card>
          <SectionTitle icon="people-outline" tint="teal">
            {t('familyTitle')}
          </SectionTitle>
          <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('familyHint')}</Text>
          {profile.members.map((member) => {
            const marks = member.allergens.length + member.diets.length + member.avoid.length;
            const active = profile.activeMember === member.id;
            return (
              <Pressable
                key={member.id}
                onPress={() => router.push({ pathname: '/member/[id]', params: { id: member.id } })}
                accessibilityRole="button"
                style={({ pressed }) => [styles.memberRow, { borderBottomColor: palette.border }, pressed && { opacity: 0.6 }]}
              >
                <Icon name={active ? 'checkmark-circle' : 'person-circle-outline'} size={26} color={active ? palette.accent : palette.muted} />
                <View style={styles.memberText}>
                  <Text style={[styles.switchLabel, { color: palette.text }]}>{member.name}</Text>
                  <Text style={{ color: palette.muted }}>
                    {active ? t('familyActive') : t('familyMarks', { count: marks })}
                  </Text>
                </View>
                <Icon name="chevron-forward" size={18} color={palette.muted} />
              </Pressable>
            );
          })}
          {profile.members.length < 8 ? (
            <View style={styles.memberAdd}>
              <TextInput
                value={memberDraft}
                onChangeText={setMemberDraft}
                placeholder={t('familyNamePlaceholder')}
                placeholderTextColor={palette.muted}
                autoCapitalize="words"
                maxLength={40}
                accessibilityLabel={t('familyNamePlaceholder')}
                style={[styles.input, styles.memberInput, { color: palette.text, borderColor: palette.border, backgroundColor: palette.surface }]}
              />
              <Button
                title={t('familyAdd')}
                disabled={!memberDraft.trim()}
                onPress={() => {
                  const id = addMember(memberDraft);
                  setMemberDraft('');
                  if (id) router.push({ pathname: '/member/[id]', params: { id } });
                }}
              />
            </View>
          ) : null}
        </Card>

        {SERVER_ENABLED ? null : (
          <Card>
            <SectionTitle icon="eye-outline" tint="blue">
              {t('visionTitle')}
            </SectionTitle>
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
          <SectionTitle icon="notifications-outline" tint="teal">
            {t('servicesTitle')}
          </SectionTitle>
          <Button title={t('alertsTitle')} variant="secondary" icon="notifications-outline" onPress={() => router.push('/alerts')} />
          <View style={[styles.serviceRow, { borderTopColor: palette.border }]}>
            <Icon name="storefront-outline" size={22} color={palette.muted} />
            <View style={styles.memberText}>
              <Text style={[styles.switchLabel, { color: palette.text }]}>{t('kaspiTitle')}</Text>
              <Text style={{ color: palette.muted }}>
                {kaspiStatus().state === 'connected' ? t('kaspiConnected') : t('kaspiNotConnected')}
              </Text>
              <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('kaspiHint')}</Text>
            </View>
          </View>
        </Card>

        <Card>
          <SectionTitle icon="book-outline" tint="violet">
            {t('dictionary')}
          </SectionTitle>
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
          <SectionTitle icon="shield-checkmark-outline" tint="blue">
            {t('privacy')}
          </SectionTitle>
          <Text style={{ color: palette.muted, lineHeight: 20 }}>
            {SERVER_ENABLED ? t('privacyText') : t('privacyTextLocal')}
          </Text>
          {IS_EXPO_GO ? <Text style={{ color: palette.muted, lineHeight: 20 }}>{t('privacyExpoGo')}</Text> : null}
          <Button title={t('deleteData')} variant="danger" onPress={confirmDelete} />
        </Card>
      </View>
    </ScrollView>
  );
}

/** Строка «название — переключатель» с высотой не меньше 44pt. */
function SwitchRow({ label, value, onToggle }: { label: string; value: boolean; onToggle: () => void }) {
  const palette = usePalette();
  return (
    <View style={[styles.switchRow, { borderBottomColor: palette.border }]}>
      <Text style={[styles.switchLabel, { color: palette.text }]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onToggle}
        accessibilityLabel={label}
        trackColor={{ true: palette.accent, false: palette.border }}
        ios_backgroundColor={palette.border}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  whoText: { flex: 1, gap: 2 },
  stats: { flexDirection: 'row', gap: spacing.sm },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  switchLabel: { fontSize: 16, flexShrink: 1, paddingRight: spacing.md, ...fontFor('400') },
  input: { borderWidth: 1, borderRadius: radius.sm, padding: spacing.md, fontSize: 16, ...fontFor('400') },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  memberText: { flex: 1, gap: 2 },
  serviceRow: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  memberAdd: { gap: spacing.sm },
  memberInput: { minHeight: 44 },
});
