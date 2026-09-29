// Провайдер OpenAI (Chat Completions). Запрос обычным fetch: один эндпоинт, без лишней зависимости.
// Модель по умолчанию — gpt-5.4-mini, меняется секретом ASSISTANT_MODEL.

import type { Completion, CompletionInput, Provider } from './provider.ts';
import type { ToolCall, WireMessage } from './protocol.ts';

const ENDPOINT = 'https://api.openai.com/v1/chat/completions';
const TIMEOUT_MS = 60_000;
const MAX_COMPLETION_TOKENS = 8_000;

type ChatMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: OpenAiToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

type OpenAiToolCall = { id: string; type: 'function'; function: { name: string; arguments: string } };

type ChatResponse = {
  model?: string;
  choices?: {
    finish_reason?: string;
    message?: { content?: string | null; refusal?: string | null; tool_calls?: OpenAiToolCall[] };
  }[];
};

export function toOpenAiMessages(system: string, messages: WireMessage[]): ChatMessage[] {
  const out: ChatMessage[] = [{ role: 'system', content: system }];
  for (const message of messages) {
    if (message.role === 'user') out.push({ role: 'user', content: message.text });
    else if (message.role === 'assistant') {
      out.push({
        role: 'assistant',
        content: message.text || null,
        ...(message.calls.length
          ? {
              tool_calls: message.calls.map((call) => ({
                id: call.id,
                type: 'function' as const,
                function: { name: call.name, arguments: JSON.stringify(call.input) },
              })),
            }
          : {}),
      });
    } else {
      for (const result of message.results) out.push({ role: 'tool', tool_call_id: result.id, content: result.content });
    }
  }
  return out;
}

export function fromOpenAi(response: ChatResponse): Completion {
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
  return { kind: 'ok', message: { text, calls, raw: { provider: 'openai', model: response.model ?? '', content: null } } };
}

export function openAiProvider(apiKey: string, model: string, fetchImpl: typeof fetch = fetch): Provider {
  return {
    name: 'openai',
    async complete({ system, tools, messages }: CompletionInput): Promise<Completion> {
      let response: Response;
      try {
        response = await fetchImpl(ENDPOINT, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: toOpenAiMessages(system, messages),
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
        if (response.status === 400) return { kind: 'error', error: 'bad_request', detail };
        return { kind: 'error', error: 'provider', detail };
      }
      return fromOpenAi((await response.json()) as ChatResponse);
    },
  };
}
