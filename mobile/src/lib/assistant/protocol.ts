// Протокол между приложением и Edge Function `assistant`.
// Копия лежит в supabase/functions/assistant/protocol.ts — меняются вместе.
//
// Формат не зависит от провайдера: приложение не знает, Anthropic за функцией или OpenAI.
// Точную реплику модели (`raw`, в том числе блоки размышлений) приложение хранит нетронутой
// и возвращает в следующем запросе: историю разговора можно только дописывать, не править.

import type { Lang } from '@/constants';

export const PROTOCOL_VERSION = 1;

export type ToolSpec = {
  name: string;
  description: string;
  /** JSON Schema параметров */
  input_schema: Record<string, unknown>;
};

export type ToolCall = { id: string; name: string; input: Record<string, unknown> };

export type ToolResult = { id: string; content: string; isError?: boolean };

/** Ответ модели как есть — провайдер и содержимое, которое нужно вернуть без изменений. */
export type RawTurn = { provider: string; model: string; content: unknown };

export type WireMessage =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; calls: ToolCall[]; raw?: RawTurn }
  | { role: 'tool'; results: ToolResult[] };

export type AssistantRequest = {
  v: typeof PROTOCOL_VERSION;
  lang: Lang;
  tools: ToolSpec[];
  messages: WireMessage[];
};

export type AssistantResponse = {
  v: typeof PROTOCOL_VERSION;
  message: { text: string; calls: ToolCall[]; raw?: RawTurn };
  /** Сколько вызовов модели осталось сегодня */
  remaining: number;
};

/**
 * Коды ошибок функции (поле `error` в JSON-ответе).
 * `not_configured` — ключ нейросети не задан: приложение отвечает само, по правилам.
 */
export type AssistantErrorCode = 'bad_request' | 'not_configured' | 'limit' | 'refusal' | 'busy' | 'provider';
