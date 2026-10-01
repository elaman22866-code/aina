import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from 'expo-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { useT } from '@/i18n';
import { SUGGESTIONS } from '@/lib/assistant/suggestions';
import { radius, spacing, TOUCH_TARGET, typography, usePalette } from '@/theme';

import { ChatMessage } from './message';
import { type ChatItem, useAssistantChat } from './use-chat';

const MAX_QUESTION = 500;

// react-native-web не знает submitBehavior: Enter в многострочном поле отправляет вопрос только
// с blurOnSubmit, а без rows поле рисуется в две строки. На телефоне эти свойства не нужны.
const WEB_INPUT = Platform.OS === 'web' ? { rows: 1, blurOnSubmit: true } : {};
/** Высота стандартной шапки iOS без статус-бара: на неё поднимается поле ввода над клавиатурой. */
const IOS_HEADER = 44;

/**
 * Ассистент: вопросы о продуктах, ответы по каталогу в телефоне. С нейросетью (если она
 * включена в Supabase и человек вошёл) — живой разговор, без неё — ответы по правилам.
 */
export function AssistantScreen() {
  const t = useT();
  const palette = usePalette();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { items, busy, send, reset } = useAssistantChat();
  const [draft, setDraft] = useState('');
  const list = useRef<FlatList<ChatItem>>(null);

  const hasChat = items.length > 0;
  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: hasChat
        ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('asstNewChat')}
              onPress={reset}
              hitSlop={spacing.sm}
              style={styles.headerButton}
            >
              <Ionicons name="create-outline" size={22} color={palette.accent} />
            </Pressable>
          )
        : undefined,
    });
  });

  function submit(text = draft) {
    if (!text.trim() || busy) return;
    setDraft('');
    send(text);
  }

  const canSend = draft.trim().length > 0 && !busy;

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + IOS_HEADER : 0}
    >
      <FlatList
        ref={list}
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ChatMessage item={item} />}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        onContentSizeChange={() => hasChat && list.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={styles.intro}>
            <Ionicons name="chatbubbles-outline" size={48} color={palette.muted} />
            <ThemedText variant="title3" style={styles.center}>
              {t('asstEmptyTitle')}
            </ThemedText>
            <ThemedText variant="subhead" tone="muted" style={styles.center}>
              {t('asstEmptyText')}
            </ThemedText>
            {SUGGESTIONS.map((group) => (
              <View key={group.title} style={styles.group}>
                <ThemedText variant="section" tone="muted">
                  {t(group.title)}
                </ThemedText>
                <View style={styles.chips}>
                  {group.questions.map((key) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      onPress={() => submit(t(key))}
                      style={({ pressed }) => [
                        styles.chip,
                        { borderColor: palette.border, backgroundColor: pressed ? palette.surfaceAlt : palette.surface },
                      ]}
                    >
                      <ThemedText variant="subhead" color={palette.accent}>
                        {t(key)}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </View>
        }
        ListFooterComponent={
          <ThemedText variant="caption" tone="muted" style={[styles.center, styles.disclaimer]}>
            {t('asstDisclaimer')}
          </ThemedText>
        }
      />

      <View style={[styles.composer, { backgroundColor: palette.surface, borderTopColor: palette.border }]}>
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={t('asstPlaceholder')}
          placeholderTextColor={palette.muted}
          multiline
          maxLength={MAX_QUESTION}
          submitBehavior="submit"
          returnKeyType="send"
          onSubmitEditing={() => submit()}
          {...WEB_INPUT}
          accessibilityLabel={t('asstPlaceholder')}
          style={[styles.input, typography.body, { color: palette.text, backgroundColor: palette.background, borderColor: palette.border }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('asstSend')}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={() => submit()}
          style={[styles.send, { backgroundColor: canSend ? palette.accent : palette.border }]}
        >
          <Ionicons name="arrow-up" size={22} color={palette.onAccent} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
  intro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  center: { textAlign: 'center' },
  group: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
  },
  disclaimer: { paddingTop: spacing.sm },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minHeight: TOUCH_TARGET,
    maxHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md - 2,
    paddingBottom: spacing.md - 2,
  },
  send: { width: TOUCH_TARGET, height: TOUCH_TARGET, borderRadius: TOUCH_TARGET / 2, alignItems: 'center', justifyContent: 'center' },
  headerButton: { minWidth: TOUCH_TARGET, minHeight: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginRight: spacing.sm },
});
