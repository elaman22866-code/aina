import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { PressableScale } from '@/components/pressable-scale';
import { ScreenHero } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { type IconName, SectionTitle } from '@/components/ui';
import { type Messages, useT } from '@/i18n';
import { SUGGESTIONS } from '@/lib/assistant/suggestions';
import { HERO_INK, radius, spacing, type Tint, TOUCH_TARGET, typography, usePalette, useTints } from '@/theme';

import { ChatMessage } from './message';
import { type ChatItem, useAssistantChat } from './use-chat';

const MAX_QUESTION = 500;

// react-native-web не знает submitBehavior: Enter в многострочном поле отправляет вопрос только
// с blurOnSubmit, а без rows поле рисуется в две строки. На телефоне эти свойства не нужны.
const WEB_INPUT = Platform.OS === 'web' ? { rows: 1, blurOnSubmit: true } : {};

/** У каждой группы подсказок свой цвет и значок: «подобрать», «разобраться», «проверить». */
const GROUP_LOOK: Partial<Record<keyof Messages, { icon: IconName; tint: Tint }>> = {
  asstGroupFind: { icon: 'search-outline', tint: 'teal' },
  asstGroupLearn: { icon: 'school-outline', tint: 'violet' },
  asstGroupCheck: { icon: 'shield-checkmark-outline', tint: 'blue' },
};

/**
 * Ассистент: вопросы о продуктах, ответы по каталогу в телефоне. С нейросетью (если она
 * включена в Supabase и человек вошёл) — живой разговор, без неё — ответы по правилам.
 */
export function AssistantScreen() {
  const t = useT();
  const palette = usePalette();
  const tints = useTints();
  const { items, busy, send, reset } = useAssistantChat();
  const [draft, setDraft] = useState('');
  const list = useRef<FlatList<ChatItem>>(null);

  const hasChat = items.length > 0;

  function submit(text = draft) {
    if (!text.trim() || busy) return;
    setDraft('');
    send(text);
  }

  const canSend = draft.trim().length > 0 && !busy;

  return (
    // Шапка теперь внутри экрана (системной нет), поэтому поле ввода поднимается над клавиатурой
    // без поправки на высоту шапки.
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHero
        title={t('tabAssistant')}
        subtitle={hasChat ? undefined : t('asstEmptyTitle')}
        right={
          hasChat ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={t('asstNewChat')}
              onPress={reset}
              hitSlop={spacing.sm}
              scaleTo={0.92}
              style={styles.heroButton}
            >
              <Ionicons name="create-outline" size={22} color={HERO_INK.text} />
            </PressableScale>
          ) : null
        }
      />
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
            <ThemedText variant="subhead" tone="muted">
              {t('asstEmptyText')}
            </ThemedText>
            {SUGGESTIONS.map((group) => {
              const look = GROUP_LOOK[group.title] ?? { icon: 'chatbubble-outline', tint: 'teal' };
              const tint = tints[look.tint];
              return (
                <View key={group.title} style={styles.group}>
                  <SectionTitle icon={look.icon} tint={look.tint}>
                    {t(group.title)}
                  </SectionTitle>
                  <View style={styles.chips}>
                    {group.questions.map((key) => (
                      <PressableScale
                        key={key}
                        accessibilityRole="button"
                        onPress={() => submit(t(key))}
                        style={[styles.chip, { backgroundColor: tint.soft }]}
                      >
                        <ThemedText variant="subhead" color={tint.ink} style={styles.chipText}>
                          {t(key)}
                        </ThemedText>
                      </PressableScale>
                    ))}
                  </View>
                </View>
              );
            })}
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
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('asstSend')}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={() => submit()}
          scaleTo={0.9}
          style={[styles.send, { backgroundColor: canSend ? palette.accent : palette.border }]}
        >
          <Ionicons name="arrow-up" size={22} color={palette.onAccent} />
        </PressableScale>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
  intro: { flex: 1, gap: spacing.md, paddingVertical: spacing.sm },
  center: { textAlign: 'center' },
  group: { gap: spacing.sm, marginTop: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
  },
  chipText: { fontWeight: '600' },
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
  heroButton: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: TOUCH_TARGET / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: HERO_INK.glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: HERO_INK.glassBorder,
  },
});
