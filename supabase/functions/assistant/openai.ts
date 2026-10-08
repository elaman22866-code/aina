// Провайдеры с API в формате OpenAI Chat Completions: сам OpenAI и Google Gemini (его
// OpenAI-совместимый адрес). Запрос обычным fetch: один эндпоинт, без лишней зависимости.
// Модель по умолчанию — в config.ts, меняется секретом ASSISTANT_MODEL.

import type { Completion, CompletionInput, Provider } from './provider.ts';
import type { ToolCall, WireMessage } from './protocol.ts';

const ENDPOINTS = {
  openai: 'https://api.openai.com/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
} as const;
export type ChatProviderName = keyof typeof ENDPOINTS;

const TIMEOUT_MS = 60_000;
const MAX_COMPLETION_TOKENS = 8_000;

type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: ChatToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

/** У Gemini в вызове ещё `extra_content.google.thought_signature` — его нужно вернуть как есть. */
type ChatToolCall = { id: string; type: 'function'; function: { name: string; arguments: string }; extra_content?: unknown };

type ChatResponse = {
  model?: string;
  choices?: {
    finish_reason?: string;
    message?: { content?: string | null; refusal?: string | null; tool_calls?: ChatToolCall[] };
  }[];
};

/**
 * Вызовы инструментов модель получает дословно — так, как сама их вернула. Gemini 3 кладёт
 * в них подпись размышлений и без неё отклоняет следующий запрос цикла инструментов.
 * Сырые вызовы пришли из приложения, поэтому берём их, только если они от того же провайдера
 * и совпадают с разобранными вызовами; иначе пересобираем.
 */
function toolCallsOf(message: Extract<WireMessage, { role: 'assistant' }>, provider: ChatProviderName): ChatToolCall[] {
  const raw = message.raw?.provider === provider ? message.raw.content : null;
  const verbatim =
    Array.isArray(raw) &&
    raw.length === message.calls.length &&
    raw.every((call, index) => typeof call === 'object' && call !== null && (call as { id?: unknown }).id === message.calls[index].id);
  if (verbatim) return raw as ChatToolCall[];
  return message.calls.map((call) => ({
    id: call.id,
    type: 'function' as const,
    function: { name: call.name, arguments: JSON.stringify(call.input) },
  }));
}

export function toOpenAiMessages(system: string, messages: WireMessage[], provider: ChatProviderName = 'openai'): ChatMessage[] {
  const out: ChatMessage[] = [{ role: 'system', content: system }];
  for (const message of messages) {
    if (message.role === 'user') out.push({ role: 'user', content: message.text });
    else if (message.role === 'assistant') {
      out.push({
        role: 'assistant',
        content: message.text || null,
        ...(message.calls.length ? { tool_calls: toolCallsOf(message, provider) } : {}),
      });
    } else {
      for (const result of message.results) out.push({ role: 'tool', tool_call_id: result.id, content: result.content });
    }
  }
  return out;
}

export function fromOpenAi(response: ChatResponse, provider: ChatProviderName = 'openai'): Completion {
  const choice = response.choices?.[0];
  const message = choice?.message;
  if (!message) return { kind: 'error', error: 'provider', detail: 'empty response' };
  if (message.refusal || choice.finish_reason === 'content_filter') return { kind: 'refusal' };

  const calls: ToolCall[] = [];
  for (const call of message.tool_calls ?? []) {
    let input: unknown = {};
    try {
      input = JSON.parse(call.function.arguments || '{}');
    } catch {
      // Оборванный JSON аргументов не выполняем: пусть модель попробует ещё раз с чистого листа.
      return { kind: 'error', error: 'provider', detail: `bad arguments for ${call.function.name}` };
    }
    calls.push({ id: call.id, name: call.function.name, input: (input ?? {}) as Record<string, unknown> });
  }
  const text = (message.content ?? '').trim();
  const raw = { provider, model: response.model ?? '', content: calls.length ? message.tool_calls : null };
  return { kind: 'ok', message: { text, calls, raw } };
}

// Gemini на неверный ключ и неподдерживаемую страну отвечает 400, а не 401/403: это настройка, а не сбой.
const SETUP_PROBLEM = /api[ _]?key|location is not supported/i;

export function chatProvider(provider: ChatProviderName, apiKey: string, model: string, fetchImpl: typeof fetch = fetch): Provider {
  return {
    name: provider,
    async complete({ system, tools, messages }: CompletionInput): Promise<Completion> {
      let response: Response;
      try {
        response = await fetchImpl(ENDPOINTS[provider], {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: toOpenAiMessages(system, messages, provider),
            tools: tools.map((tool) => ({
              type: 'function',
              function: { name: tool.name, description: tool.description, parameters: tool.input_schema },
            })),
            max_completion_tokens: MAX_COMPLETION_TOKENS,
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (error) {
        return { kind: 'error', error: 'provider', detail: error instanceof Error ? error.message : String(error) };
      }

      if (!response.ok) {
        const detail = `${response.status} ${(await response.text().catch(() => '')).slice(0, 300)}`;
        if (response.status === 401 || response.status === 403 || response.status === 404) return { kind: 'error', error: 'config', detail };
        if (response.status === 429 || response.status >= 500) return { kind: 'error', error: 'busy', detail };
        if (response.status === 400) return { kind: 'error', error: SETUP_PROBLEM.test(detail) ? 'config' : 'bad_request', detail };
        return { kind: 'error', error: 'provider', detail };
      }
      return fromOpenAi((await response.json()) as ChatResponse, provider);
    },
  };
}
