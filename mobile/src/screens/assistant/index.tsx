import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { HeaderButton, ScreenHeader } from '@/components/screen-hero';
import { ThemedText } from '@/components/themed-text';
import { type IconName, SectionTitle } from '@/components/ui';
import { type Messages, useT } from '@/i18n';
import { SUGGESTIONS } from '@/lib/assistant/suggestions';
import { fontFor, shadows, spacing, type Tint, TOUCH_TARGET, typography, usePalette, useTints } from '@/theme';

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
export function AssistantScreen({ ask, askId }: { ask?: string; askId?: string } = {}) {
  const t = useT();
  const palette = usePalette();
  const tints = useTints();
  const { items, busy, send, reset } = useAssistantChat();
  const [draft, setDraft] = useState('');
  const list = useRef<FlatList<ChatItem>>(null);

  // Вопрос, пришедший с карточки товара, задаём один раз на каждое нажатие (askId).
  const askedId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!ask || !askId || askedId.current === askId) return;
    askedId.current = askId;
    send(ask);
  }, [ask, askId, send]);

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
      <ScreenHeader
        title={t('tileAssistant')}
        right={hasChat ? <HeaderButton icon="create-outline" label={t('asstNewChat')} onPress={reset} /> : null}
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
            <ThemedText variant="title2" accessibilityRole="header">
              {t('asstEmptyTitle')}
            </ThemedText>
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

      <View style={[styles.composer, { backgroundColor: palette.background }]}>
        {/* Тень — на обёртке: у поля ввода стиль текста, тени View он не принимает. */}
        <View style={[styles.inputWrap, shadows.card]}>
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
            style={[styles.input, typography.body, { color: palette.text, backgroundColor: palette.surface, borderColor: palette.border }]}
          />
        </View>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('asstSend')}
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          onPress={() => submit()}
          scaleTo={0.9}
          style={[styles.send, canSend && shadows.card, { backgroundColor: canSend ? palette.buttonTo : palette.border }]}
        >
          <Icon name="arrow-up" size={22} color={canSend ? palette.onButton : palette.muted} />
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
    // Длинная подсказка переносится на вторую строку, а не уходит за край экрана.
    maxWidth: '100%',
    borderRadius: 22,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: TOUCH_TARGET,
    justifyContent: 'center',
  },
  chipText: { ...fontFor('600') },
  disclaimer: { paddingTop: spacing.sm },
  // Поле ввода — белая «таблетка» на фоне экрана, кнопка отправки — зелёный круг, как в чатах образцов.
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  inputWrap: { flex: 1, borderRadius: 24 },
  input: {
    minHeight: 48,
    maxHeight: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md - 1,
    paddingBottom: spacing.md - 1,
  },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
