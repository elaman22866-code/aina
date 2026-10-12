import { useRef, useState } from 'react';

import { useAuth } from '@/hooks/use-auth';
import { useProfile } from '@/hooks/use-profile';
import { useT } from '@/i18n';
import { type Assistant, createAssistant, type Reply } from '@/lib/assistant/client';
import { deviceTools, supabaseTransport } from '@/lib/assistant/device';

export type ChatItem =
  | { id: string; role: 'user'; text: string }
  | ({ id: string; role: 'assistant' } & Reply)
  | { id: string; role: 'pending' };

/**
 * Чат ассистента. Разговор живёт, пока открыто приложение; новый начинается кнопкой
 * «Новый разговор» или сам — при смене языка, аккаунта или профиля: ответы, сказанные
 * под другой профиль, модели лучше не помнить.
 */
export function useAssistantChat() {
  const t = useT();
  const { profile, checks } = useProfile();
  const { userId } = useAuth();
  const [items, setItems] = useState<ChatItem[]>([]);
  const current = useRef<{ key: string; assistant: Assistant } | null>(null);
  const counter = useRef(0);

  const busy = items.some((item) => item.role === 'pending');
  const key = [profile.lang, userId ?? '', checks.allergens.join(), checks.diets.join(), checks.avoid.join()].join('|');

  async function assistantFor(): Promise<Assistant> {
    if (current.current?.key !== key) {
      const tools = await deviceTools(profile.lang, checks);
      // Нейросеть — только для вошедших: функция в Supabase пускает по токену пользователя.
      const transport = userId ? supabaseTransport() : null;
      current.current = { key, assistant: createAssistant({ lang: profile.lang, tools, transport }) };
    }
    return current.current.assistant;
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    const id = String((counter.current += 1));
    const pending = `${id}-pending`;
    setItems((prev) => [...prev, { id: `${id}-q`, role: 'user', text: question }, { id: pending, role: 'pending' }]);

    let answer: ChatItem;
    try {
      const reply = await (await assistantFor()).ask(question);
      answer = { id: `${id}-a`, role: 'assistant', ...reply };
    } catch (error) {
      console.warn('Ассистент не ответил:', error);
      answer = { id: `${id}-a`, role: 'assistant', mode: 'local', text: t('asstError'), products: [], note: null, remaining: null };
    }
    setItems((prev) => prev.map((item) => (item.id === pending ? answer : item)));
  }

  function reset() {
    current.current?.assistant.reset();
    setItems([]);
  }

  return { items, busy, send, reset };
}
