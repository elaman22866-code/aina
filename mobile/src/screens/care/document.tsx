import * as Clipboard from 'expo-clipboard';
import * as Print from 'expo-print';
import { router, Stack } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, CenteredState, type IconName, Loading } from '@/components/ui';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { buildDocument, type DocumentKind, documentHtml, documentText } from '@/lib/care/documents';
import type { Incident } from '@/lib/care/incident';
import { loadIncident, saveIncident } from '@/lib/care/store';
import { fontFor, radius, shadows, spacing, typography, usePalette } from '@/theme';

import { EOTINISH_URL } from './plan';

/**
 * Документ обращения: заявление в КСЭК или претензия продавцу. Текст собирается из данных обращения;
 * его можно поправить прямо здесь (правки сохраняются в обращении), скопировать, сохранить в PDF
 * и отправить через «Поделиться». Подать заявление AINA не может — интеграции с e-Otinish нет,
 * поэтому кнопка лишь открывает портал, а экран честно об этом пишет.
 */
export function CareDocumentScreen({ id, kind }: { id: string; kind: DocumentKind }) {
  const t = useT();
  const palette = usePalette();
  const { profile } = useProfile();
  const [incident, setIncident] = useState<Incident | null | undefined>(undefined);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = kind === 'ksek' ? t('careDocKsek') : t('careDocClaim');

  useEffect(() => {
    let alive = true;
    loadIncident(id)
      .then((found) => {
        if (!alive) return;
        setIncident(found);
        if (found) setText(documentText(kind, found, profile.lang, new Date()));
      })
      .catch(() => alive && setIncident(null));
    return () => {
      alive = false;
    };
  }, [id, kind, profile.lang]);

  if (incident === undefined) return <Loading />;
  if (incident === null) {
    return (
      <CenteredState title={t('careGone')}>
        <Button title={t('back')} onPress={() => router.back()} />
      </CenteredState>
    );
  }

  const edited = (kind === 'ksek' ? incident.ksekText : incident.claimText) !== null;
  const persist = async (value: string | null) => {
    const next = { ...incident, [kind === 'ksek' ? 'ksekText' : 'claimText']: value };
    setIncident(next);
    await saveIncident(next).catch(() => {});
  };

  const finishEditing = async () => {
    setEditing(false);
    await persist(text);
  };

  const reset = () =>
    Alert.alert(t('careDocReset'), t('careDocResetConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('careDocReset'),
        style: 'destructive',
        onPress: async () => {
          await persist(null);
          setText(buildDocument(kind, incident, profile.lang, new Date()));
        },
      },
    ]);

  const copy = async () => {
    await Clipboard.setStringAsync(text);
    Alert.alert(t('careDocCopied'));
  };

  const pdf = async () => {
    setBusy(true);
    try {
      const html = documentHtml(title, text);
      if (Platform.OS === 'web') {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
      }
    } catch {
      Alert.alert(t('carePdfFailed'));
    } finally {
      setBusy(false);
    }
  };

  const actions: { icon: IconName; label: string; onPress: () => void }[] = [
    { icon: 'copy-outline', label: t('careDocCopy'), onPress: copy },
    { icon: 'document-outline', label: t('careDocPdf'), onPress: pdf },
    { icon: 'share-outline', label: t('careDocShare'), onPress: () => Share.share({ message: text, title }) },
  ];
  if (kind === 'ksek') actions.push({ icon: 'open-outline', label: t('careDocEotinish'), onPress: () => Linking.openURL(EOTINISH_URL) });

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title }} />

      <View style={[styles.note, { backgroundColor: palette.attentionSoft }]}>
        <Icon name="information-circle" size={20} color={palette.attentionInk} />
        <ThemedText variant="footnote" color={palette.attentionInk} style={styles.flex}>
          {kind === 'ksek' ? t('careDocNoteKsek') : t('careDocNoteClaim')}
        </ThemedText>
      </View>

      <View style={styles.actions}>
        {actions.map((action) => (
          <Pressable
            key={action.label}
            onPress={action.onPress}
            disabled={busy}
            accessibilityRole="button"
            style={[styles.action, { backgroundColor: palette.accentSoft }]}
          >
            <Icon name={action.icon} size={20} color={palette.accentInk} />
            <ThemedText variant="subhead" color={palette.accentInk} style={styles.actionLabel} numberOfLines={1}>
              {action.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={[styles.paper, shadows.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
        {editing ? (
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            autoFocus
            accessibilityLabel={title}
            style={[styles.editor, { color: palette.text }]}
          />
        ) : (
          <ThemedText variant="subhead" selectable>
            {text}
          </ThemedText>
        )}
      </View>

      {editing ? (
        <Button title={t('careDocDone')} icon="checkmark" onPress={finishEditing} />
      ) : (
        <Button title={t('careDocEdit')} icon="create-outline" variant="secondary" onPress={() => setEditing(true)} />
      )}
      {edited && !editing ? <Button title={t('careDocReset')} icon="refresh" variant="plain" onPress={reset} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  flex: { flex: 1 },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, alignItems: 'flex-start' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: {
    flexBasis: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  actionLabel: { flexShrink: 1, ...fontFor('600') },
  paper: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: spacing.lg },
  editor: { fontSize: typography.subhead.fontSize, lineHeight: typography.subhead.lineHeight, minHeight: 320, textAlignVertical: 'top', ...fontFor('400') },
});
