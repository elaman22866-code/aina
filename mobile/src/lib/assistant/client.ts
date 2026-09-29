// Разговор с ассистентом. С нейросетью — цикл: приложение → Edge Function → модель просит
// инструмент → телефон выполняет его по своему каталогу → результат обратно → ответ. Без неё
// (ключ не задан, нет аккаунта или сети, исчерпан лимит) отвечает локальный режим.
//
// Сеть и инструменты передаются снаружи: в тестах их подменяют, в приложении — device.ts.

import type { Lang } from '@/constants';

import { answerLocally } from './local';
import {
  type AssistantRequest,
  type AssistantResponse,
  PROTOCOL_VERSION,
  type ToolResult,
  type WireMessage,
} from './protocol';
import { tr } from './text';
import { type AssistantTools, type ProductBrief, TOOL_SPECS } from './tools';

export type TransportError = 'not_configured' | 'unauthorized' | 'limit' | 'refusal' | 'busy' | 'network' | 'error';

export type TransportResult = { ok: true; data: AssistantResponse } | { ok: false; error: TransportError };

/** Один запрос к функции. Ошибки возвращаются значением, а не исключением. */
export type Transport = (request: AssistantRequest) => Promise<TransportResult>;

export type Reply = {
  /** ai — ответила нейросеть; local — приложение само, по правилам и каталогу */
  mode: 'ai' | 'local';
  text: string;
  products: ProductBrief[];
  /** Почему ответ локальный, хотя нейросеть могла бы ответить */
  note: 'limit' | 'unavailable' | null;
  remaining: number | null;
};

/** Шагов «модель → инструменты» на один вопрос. Больше — модель зациклилась. */
export const MAX_STEPS = 6;
/** Сколько вопросов держать в памяти разговора: дальше история начинается заново. */
const MAX_QUESTIONS = 10;
const MAX_HISTORY_CHARS = 100_000;
/** После «не настроено» не спрашиваем функцию какое-то время: ответ заранее известен. */
const NOT_CONFIGURED_PAUSE_MS = 10 * 60 * 1000;
const MAX_CARDS = 5;

// Штрихкод после названия товара: модель ставит его по просьбе системного промпта функции.
const MARKER = /\s*\[\[\s*(\d{8,14})\s*\]\]/g;

export function createAssistant(deps: {
  lang: Lang;
  tools: AssistantTools;
  /** null — нейросеть недоступна (нет аккаунта или ключей Supabase): только локальный режим */
  transport: Transport | null;
  now?: () => number;
}) {
  const now = deps.now ?? Date.now;
  // История только дописывается: модели нужны её собственные прошлые ответы байт в байт.
  let history: WireMessage[] = [];
  let aiPausedUntil = 0;

  async function askAi(question: string): Promise<{ ok: true; reply: Reply } | { ok: false; error: TransportError }> {
    const tooLong =
      history.filter((m) => m.role === 'user').length >= MAX_QUESTIONS || JSON.stringify(history).length > MAX_HISTORY_CHARS;
    const base = tooLong ? [] : history;
    const turn: WireMessage[] = [{ role: 'user', text: question }];
    const seen = new Map<string, ProductBrief>();
    let lastProducts: ProductBrief[] = [];

    for (let step = 0; step < MAX_STEPS; step++) {
      const result = await deps.transport!({ v: PROTOCOL_VERSION, lang: deps.lang, tools: TOOL_SPECS, messages: [...base, ...turn] });
      if (!result.ok) {
        // Посреди цикла история уже с запросом инструмента без ответа — такую не продолжить.
        if (step > 0) history = [];
        return { ok: false, error: result.error };
      }

      const { message, remaining } = result.data;
      turn.push({ role: 'assistant', text: message.text, calls: message.calls, raw: message.raw });
      if (!message.calls.length) {
        history = [...base, ...turn];
        return { ok: true, reply: { mode: 'ai', ...present(message.text, seen, lastProducts), note: null, remaining } };
      }

      const results: ToolResult[] = [];
      for (const call of message.calls) {
        const outcome = await deps.tools.run(call.name, call.input ?? {}).catch(() => ({
          content: JSON.stringify({ error: 'The tool failed on the phone.' }),
          isError: true,
          products: [] as ProductBrief[],
        }));
        results.push(outcome.isError ? { id: call.id, content: outcome.content, isError: true } : { id: call.id, content: outcome.content });
        for (const product of outcome.products) seen.set(product.barcode, product);
        if (outcome.products.length) lastProducts = outcome.products;
      }
      turn.push({ role: 'tool', results });
    }
    history = [];
    return { ok: false, error: 'error' };
  }

  return {
    async ask(question: string): Promise<Reply> {
      let note: Reply['note'] = null;
      if (deps.transport && now() >= aiPausedUntil) {
        const ai = await askAi(question);
        if (ai.ok) return ai.reply;
        if (ai.error === 'refusal') {
          return { mode: 'ai', text: tr(deps.lang, 'asstRefusal'), products: [], note: null, remaining: null };
        }
        if (ai.error === 'not_configured') aiPausedUntil = now() + NOT_CONFIGURED_PAUSE_MS;
        else note = ai.error === 'limit' ? 'limit' : 'unavailable';
      }
      const local = await answerLocally(question, deps.tools, deps.lang);
      return { mode: 'local', text: local.text, products: local.products, note, remaining: null };
    },

    /** Новый разговор: модель забывает прежние вопросы. */
    reset() {
      history = [];
    },
  };
}

export type Assistant = ReturnType<typeof createAssistant>;

/**
 * Текст модели → текст для экрана и карточки товаров. Метки [[штрихкод]] убираются, по ним
 * строятся карточки — только тех товаров, что реально вернули инструменты: выдуманный
 * моделью штрихкод карточкой не станет. Меток нет — карточки последнего найденного списка.
 */
export function present(text: string, seen: Map<string, ProductBrief>, fallback: ProductBrief[]) {
  const marked = [...new Set([...text.matchAll(MARKER)].map((m) => m[1]))];
  const clean = text
    .replace(MARKER, '')
    .replace(/\*\*|__/g, '')
    .replace(/^#{1,6}\s*/gm, '')
    .trim();
  const products = marked.length
    ? marked.flatMap((barcode) => (seen.has(barcode) ? [seen.get(barcode)!] : []))
    : fallback;
  return { text: clean, products: products.slice(0, MAX_CARDS) };
}
