// Провайдер Anthropic (Claude). Официальный SDK; модель по умолчанию — claude-opus-5
// (меняется секретом ASSISTANT_MODEL, см. supabase/README.md).

import Anthropic from 'npm:@anthropic-ai/sdk@0.128.0';

import { fromAnthropic, toAnthropicMessages, toAnthropicTools } from './anthropic-format.ts';
import type { Effort } from './config.ts';
import type { Completion, Provider } from './provider.ts';

/**
 * Модели, для которых включён серверный запасной вариант `fallbacks: "default"`: если
 * классификаторы безопасности модели отклонят безобидный вопрос, API само повторит его
 * на рекомендованной модели в том же запросе. Для других моделей параметр не передаём.
 */
const DEFAULT_FALLBACKS = new Set(['claude-opus-5', 'claude-fable-5-1']);
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

// Потолок на размышления вместе с ответом. Платится только то, что модель реально написала.
const MAX_TOKENS = 16_000;

export function anthropicProvider(apiKey: string, model: string, effort: Effort | null): Provider {
  // Функция живёт не дольше пары минут: одна повторная попытка и минута на ответ.
  const client = new Anthropic({ apiKey, timeout: 60_000, maxRetries: 1 });
  const fallbacks = DEFAULT_FALLBACKS.has(model);

  return {
    name: 'anthropic',
    async complete({ system, tools, messages }): Promise<Completion> {
      const params = {
        model,
        max_tokens: MAX_TOKENS,
        system,
        tools: toAnthropicTools(tools),
        messages: toAnthropicMessages(messages),
        // Кэш префикса: системный промпт и описания инструментов одинаковы у всех запросов.
        cache_control: { type: 'ephemeral' },
        ...(effort ? { output_config: { effort } } : {}),
        ...(fallbacks ? { betas: [FALLBACK_BETA], fallbacks: 'default' } : {}),
      };
      try {
        // Типы SDK отстают от новых параметров (fallbacks: "default"), поэтому приведение.
        const response: Anthropic.Beta.BetaMessage = await client.beta.messages.create(params as never);
        return fromAnthropic(response);
      } catch (error) {
        return failure(error);
      }
    },
  };
}

function failure(error: unknown): Completion {
  const detail = error instanceof Error ? error.message : String(error);
  // Порядок — от частного к общему: в TypeScript SDK APIConnectionError — подкласс APIError.
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return { kind: 'error', error: 'config', detail };
  }
  if (error instanceof Anthropic.NotFoundError) return { kind: 'error', error: 'config', detail };
  if (error instanceof Anthropic.BadRequestError) return { kind: 'error', error: 'bad_request', detail };
  if (error instanceof Anthropic.RateLimitError) return { kind: 'error', error: 'busy', detail };
  if (error instanceof Anthropic.InternalServerError) return { kind: 'error', error: 'busy', detail };
  if (error instanceof Anthropic.APIConnectionError) return { kind: 'error', error: 'provider', detail };
  if (error instanceof Anthropic.APIError) return { kind: 'error', error: 'provider', detail };
  return { kind: 'error', error: 'provider', detail };
}
