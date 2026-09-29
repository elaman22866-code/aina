// Перевод разговора в формат Claude Messages API и обратно. Без обращения к сети: только типы SDK,
// поэтому файл проверяется тестами и в Node (`npm run test:functions` в mobile/).

import type Anthropic from 'npm:@anthropic-ai/sdk@0.128.0';

import type { Completion } from './provider.ts';
import type { ToolSpec, WireMessage } from './protocol.ts';

type MessageParam = Anthropic.Beta.BetaMessageParam;
type ContentBlockParam = Anthropic.Beta.BetaContentBlockParam;
type Tool = Anthropic.Beta.BetaTool;
type Message = Anthropic.Beta.BetaMessage;
type Block = Message['content'][number];

export function toAnthropicTools(tools: ToolSpec[]): Tool[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: tool.input_schema as Tool['input_schema'],
  }));
}

export function toAnthropicMessages(messages: WireMessage[]): MessageParam[] {
  return messages.map((message): MessageParam => {
    switch (message.role) {
      case 'user':
        return { role: 'user', content: message.text };
      case 'assistant': {
        // Свой прошлый ответ модель получает дословно — вместе с блоками размышлений и их подписями.
        // Пересобранный из текста ответ API примет, но рассуждения посреди цикла инструментов потеряются.
        const raw = message.raw;
        if (raw?.provider === 'anthropic' && Array.isArray(raw.content) && raw.content.length) {
          return { role: 'assistant', content: raw.content as ContentBlockParam[] };
        }
        const content: ContentBlockParam[] = [];
        if (message.text) content.push({ type: 'text', text: message.text });
        for (const call of message.calls) content.push({ type: 'tool_use', id: call.id, name: call.name, input: call.input });
        return { role: 'assistant', content: content.length ? content : [{ type: 'text', text: '…' }] };
      }
      case 'tool':
        return {
          role: 'user',
          content: message.results.map((result) => ({
            type: 'tool_result' as const,
            tool_use_id: result.id,
            content: result.content,
            ...(result.isError ? { is_error: true } : {}),
          })),
        };
    }
  });
}

const typeOf = (block: Block) => (block as { type: string }).type;

/**
 * Серверный запасной вариант (`fallbacks`): если основная модель отказала, ответ дописывает
 * другая, а границу отмечает блок `fallback`. Размышления и вызовы инструментов до последней
 * границы принадлежат отказавшей модели, и возвращать их в следующем запросе нельзя —
 * остаются только текстовые блоки (так требует документация Claude API).
 */
export function afterFallback(blocks: Block[]): Block[] {
  let last = -1;
  blocks.forEach((block, index) => {
    if (typeOf(block) === 'fallback') last = index;
  });
  if (last < 0) return blocks;
  return blocks.filter((block, index) => index > last || typeOf(block) === 'text');
}

export function fromAnthropic(response: Message): Completion {
  // Отказ проверяется до чтения содержимого: при нём content пустой или оборван.
  if (response.stop_reason === 'refusal') return { kind: 'refusal' };

  const content = afterFallback(response.content);
  const text = content
    .flatMap((block) => (block.type === 'text' ? [block.text] : []))
    .join('\n\n')
    .trim();
  const calls = content.flatMap((block) =>
    block.type === 'tool_use'
      ? [{ id: block.id, name: block.name, input: (block.input ?? {}) as Record<string, unknown> }]
      : [],
  );
  // Ответ оборвался на лимите токенов посреди вызова инструмента — аргументы могут быть неполными.
  if (response.stop_reason === 'max_tokens' && calls.length) {
    return { kind: 'error', error: 'provider', detail: 'max_tokens reached inside a tool call' };
  }
  return {
    kind: 'ok',
    message: { text, calls, raw: { provider: 'anthropic', model: response.model, content } },
  };
}
