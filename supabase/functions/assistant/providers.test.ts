// Перевод разговора в форматы провайдеров и обратно, настройки из секретов.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { afterFallback, fromAnthropic, toAnthropicMessages } from './anthropic-format.ts';
import { readConfig } from './config.ts';
import { chatProvider, fromOpenAi, toOpenAiMessages } from './openai.ts';
import type { WireMessage } from './protocol.ts';

const THINKING = { type: 'thinking', thinking: '', signature: 'sig-abc' };
const TOOL_USE = { type: 'tool_use', id: 'toolu_1', name: 'search_products', input: { query: 'шоколад' } };

const conversation: WireMessage[] = [
  { role: 'user', text: 'Шоколад без пальмового масла' },
  {
    role: 'assistant',
    text: '',
    calls: [{ id: 'toolu_1', name: 'search_products', input: { query: 'шоколад' } }],
    raw: { provider: 'anthropic', model: 'claude-opus-5', content: [THINKING, TOOL_USE] },
  },
  { role: 'tool', results: [{ id: 'toolu_1', content: '{"found":3}' }] },
];

// ---------------------------------------------------------------- Anthropic

test('Anthropic: своя реплика возвращается дословно, с блоком размышлений', () => {
  const messages = toAnthropicMessages(conversation);
  assert.deepEqual(messages[0], { role: 'user', content: 'Шоколад без пальмового масла' });
  assert.deepEqual(messages[1], { role: 'assistant', content: [THINKING, TOOL_USE] });
  assert.deepEqual(messages[2], {
    role: 'user',
    content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"found":3}' }],
  });
});

test('Anthropic: реплика другого провайдера пересобирается из текста и вызовов', () => {
  const [, assistant] = toAnthropicMessages([
    conversation[0],
    { ...(conversation[1] as Extract<WireMessage, { role: 'assistant' }>), raw: { provider: 'openai', model: 'x', content: null } },
  ]);
  assert.deepEqual(assistant, {
    role: 'assistant',
    content: [{ type: 'tool_use', id: 'toolu_1', name: 'search_products', input: { query: 'шоколад' } }],
  });
});

test('Anthropic: ошибка инструмента помечается is_error', () => {
  const [message] = toAnthropicMessages([{ role: 'tool', results: [{ id: 't', content: '{"error":1}', isError: true }] }]);
  assert.deepEqual(message.content, [{ type: 'tool_result', tool_use_id: 't', content: '{"error":1}', is_error: true }]);
});

const response = (over: Record<string, unknown>) =>
  ({ model: 'claude-opus-5', stop_reason: 'end_turn', content: [], ...over }) as never;

test('Anthropic: ответ с вызовом инструмента', () => {
  const result = fromAnthropic(response({ stop_reason: 'tool_use', content: [THINKING, { type: 'text', text: 'Ищу.' }, TOOL_USE] }));
  assert.equal(result.kind, 'ok');
  if (result.kind !== 'ok') return;
  assert.equal(result.message.text, 'Ищу.');
  assert.deepEqual(result.message.calls, [{ id: 'toolu_1', name: 'search_products', input: { query: 'шоколад' } }]);
  // Сырой ответ целиком: без блока размышлений следующий запрос потерял бы рассуждения модели.
  assert.deepEqual(result.message.raw, {
    provider: 'anthropic',
    model: 'claude-opus-5',
    content: [THINKING, { type: 'text', text: 'Ищу.' }, TOOL_USE],
  });
});

test('Anthropic: отказ проверяется раньше содержимого', () => {
  assert.deepEqual(fromAnthropic(response({ stop_reason: 'refusal', content: [{ type: 'text', text: 'частич' }] })), {
    kind: 'refusal',
  });
});

test('Anthropic: обрыв на max_tokens внутри вызова инструмента — ошибка, а не кривые аргументы', () => {
  assert.equal(fromAnthropic(response({ stop_reason: 'max_tokens', content: [TOOL_USE] })).kind, 'error');
});

test('Anthropic: после запасной модели блоки отказавшей не возвращаются', () => {
  const blocks = [
    { type: 'thinking', thinking: '', signature: 'declined' },
    { type: 'text', text: 'Начало. ' },
    { type: 'tool_use', id: 'x', name: 'get_product', input: {} },
    { type: 'fallback', from: { model: 'claude-opus-5' }, to: { model: 'claude-opus-4-8' } },
    { type: 'text', text: 'Продолжение.' },
  ] as never[];
  assert.deepEqual(afterFallback(blocks), [
    { type: 'text', text: 'Начало. ' },
    { type: 'text', text: 'Продолжение.' },
  ]);
});

// ---------------------------------------------------------------- OpenAI

test('OpenAI: история в формате Chat Completions', () => {
  const messages = toOpenAiMessages('SYSTEM', conversation);
  assert.deepEqual(messages, [
    { role: 'system', content: 'SYSTEM' },
    { role: 'user', content: 'Шоколад без пальмового масла' },
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        { id: 'toolu_1', type: 'function', function: { name: 'search_products', arguments: '{"query":"шоколад"}' } },
      ],
    },
    { role: 'tool', tool_call_id: 'toolu_1', content: '{"found":3}' },
  ]);
});

test('OpenAI: ответ, отказ и оборванные аргументы', () => {
  const ok = fromOpenAi({
    model: 'gpt-5.4-mini',
    choices: [
      {
        finish_reason: 'tool_calls',
        message: {
          content: null,
          tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'get_product', arguments: '{"barcode":"1"}' } }],
        },
      },
    ],
  });
  assert.deepEqual(ok, {
    kind: 'ok',
    message: {
      text: '',
      calls: [{ id: 'call_1', name: 'get_product', input: { barcode: '1' } }],
      raw: {
        provider: 'openai',
        model: 'gpt-5.4-mini',
        content: [{ id: 'call_1', type: 'function', function: { name: 'get_product', arguments: '{"barcode":"1"}' } }],
      },
    },
  });
  const text = fromOpenAi({ model: 'm', choices: [{ finish_reason: 'stop', message: { content: ' Готово ' } }] });
  assert.deepEqual(text, { kind: 'ok', message: { text: 'Готово', calls: [], raw: { provider: 'openai', model: 'm', content: null } } });
  assert.deepEqual(fromOpenAi({ choices: [{ message: { content: null, refusal: 'no' } }] }), { kind: 'refusal' });
  assert.equal(
    fromOpenAi({
      choices: [{ message: { tool_calls: [{ id: 'c', type: 'function', function: { name: 'x', arguments: '{"bar' } }] } }],
    }).kind,
    'error',
  );
});

test('OpenAI: HTTP-ошибки превращаются в понятные коды', async () => {
  const statusOf = async (status: number) => {
    const fake = (async () => new Response('{"error":{}}', { status })) as typeof fetch;
    const result = await chatProvider('openai', 'sk-test', 'gpt-5.4-mini', fake).complete({ system: 's', tools: [], messages: [] });
    return result.kind === 'error' ? result.error : result.kind;
  };
  assert.equal(await statusOf(401), 'config');
  assert.equal(await statusOf(429), 'busy');
  assert.equal(await statusOf(500), 'busy');
  assert.equal(await statusOf(400), 'bad_request');
});

test('OpenAI: запрос несёт ключ только в заголовке и описания инструментов', async () => {
  let sent: { url: string; init: RequestInit } | null = null;
  const fake = (async (url: string, init: RequestInit) => {
    sent = { url, init };
    return Response.json({ model: 'm', choices: [{ finish_reason: 'stop', message: { content: 'Готово' } }] });
  }) as unknown as typeof fetch;
  const result = await chatProvider('openai', 'sk-test', 'gpt-5.4-mini', fake).complete({
    system: 'SYSTEM',
    tools: [{ name: 'get_product', description: 'd', input_schema: { type: 'object' } }],
    messages: [{ role: 'user', text: 'привет' }],
  });
  assert.equal(result.kind, 'ok');
  const { url, init } = sent!;
  assert.equal(url, 'https://api.openai.com/v1/chat/completions');
  assert.equal((init.headers as Record<string, string>).Authorization, 'Bearer sk-test');
  const body = JSON.parse(init.body as string);
  assert.equal(body.model, 'gpt-5.4-mini');
  assert.deepEqual(body.tools[0], { type: 'function', function: { name: 'get_product', description: 'd', parameters: { type: 'object' } } });
});

// ---------------------------------------------------------------- Gemini

const SIGNED_CALL = {
  id: 'function-call-1',
  type: 'function',
  function: { name: 'search_products', arguments: '{"query":"шоколад"}' },
  extra_content: { google: { thought_signature: 'CvcQAdHN2O==' } },
};

test('Gemini: подпись размышлений уходит обратно вместе с вызовом', () => {
  const answer = fromOpenAi(
    { model: 'gemini-3.5-flash-lite', choices: [{ finish_reason: 'tool_calls', message: { content: null, tool_calls: [SIGNED_CALL] } }] },
    'gemini',
  );
  assert.equal(answer.kind, 'ok');
  if (answer.kind !== 'ok') return;
  assert.deepEqual(answer.message.calls, [{ id: 'function-call-1', name: 'search_products', input: { query: 'шоколад' } }]);
  assert.deepEqual(answer.message.raw, { provider: 'gemini', model: 'gemini-3.5-flash-lite', content: [SIGNED_CALL] });

  const history: WireMessage[] = [
    conversation[0],
    { role: 'assistant', ...answer.message },
    { role: 'tool', results: [{ id: 'function-call-1', content: '{"found":3}' }] },
  ];
  const [, , assistant, tool] = toOpenAiMessages('SYSTEM', history, 'gemini');
  assert.deepEqual(assistant, { role: 'assistant', content: null, tool_calls: [SIGNED_CALL] });
  assert.deepEqual(tool, { role: 'tool', tool_call_id: 'function-call-1', content: '{"found":3}' });
});

test('Gemini: чужие или не совпавшие сырые вызовы не берутся — вызовы пересобираются', () => {
  const calls = [{ id: 'function-call-1', name: 'search_products', input: { query: 'шоколад' } }];
  const rebuilt = [{ id: 'function-call-1', type: 'function', function: { name: 'search_products', arguments: '{"query":"шоколад"}' } }];
  const toolCalls = (raw: { provider: string; model: string; content: unknown }) => {
    const [, , assistant] = toOpenAiMessages('S', [conversation[0], { role: 'assistant', text: '', calls, raw }], 'gemini');
    return (assistant as { tool_calls?: unknown }).tool_calls;
  };
  assert.deepEqual(toolCalls({ provider: 'openai', model: 'x', content: [SIGNED_CALL] }), rebuilt);
  assert.deepEqual(toolCalls({ provider: 'gemini', model: 'x', content: [{ ...SIGNED_CALL, id: 'other' }] }), rebuilt);
  assert.deepEqual(toolCalls({ provider: 'gemini', model: 'x', content: 'мусор' }), rebuilt);
});

test('Gemini: свой адрес, а неверный ключ и чужая страна — настройка, а не сбой', async () => {
  let url = '';
  const reply = (status: number, body: string) =>
    (async (target: string) => {
      url = target;
      return new Response(body, { status });
    }) as unknown as typeof fetch;
  const errorOf = async (status: number, body: string) => {
    const result = await chatProvider('gemini', 'key', 'gemini-3.5-flash-lite', reply(status, body)).complete({
      system: 's',
      tools: [],
      messages: [{ role: 'user', text: 'привет' }],
    });
    return result.kind === 'error' ? result.error : result.kind;
  };
  assert.equal(await errorOf(400, '[{"error":{"message":"API key not valid. Please pass a valid API key."}}]'), 'config');
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(await errorOf(400, '[{"error":{"message":"User location is not supported for the API use."}}]'), 'config');
  assert.equal(await errorOf(400, '[{"error":{"message":"Invalid JSON payload"}}]'), 'bad_request');
  assert.equal(await errorOf(429, '[{"error":{"status":"RESOURCE_EXHAUSTED"}}]'), 'busy');
});

// ---------------------------------------------------------------- настройки

test('настройки: без провайдера или ключа нейросеть выключена', () => {
  const env = (vars: Record<string, string>) => (name: string) => vars[name];
  assert.equal(readConfig(env({})).provider, null);
  assert.equal(readConfig(env({ ASSISTANT_PROVIDER: 'anthropic' })).provider, null);
  assert.equal(readConfig(env({ ASSISTANT_PROVIDER: 'mistral', ANTHROPIC_API_KEY: 'k' })).provider, null);
});

test('настройки: Claude по умолчанию — claude-opus-5 с низким уровнем усилий', () => {
  const config = readConfig((name) => ({ ASSISTANT_PROVIDER: 'Anthropic', ANTHROPIC_API_KEY: ' sk-ant ' })[name]);
  assert.deepEqual(config, { provider: 'anthropic', apiKey: 'sk-ant', model: 'claude-opus-5', effort: 'low', dailyLimit: 50 });
});

test('настройки: своя модель — уровень усилий только если задан явно', () => {
  const vars: Record<string, string> = { ASSISTANT_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', ASSISTANT_MODEL: 'claude-haiku-4-5' };
  assert.equal(readConfig((name) => vars[name]).effort, null);
  assert.equal(readConfig((name) => ({ ...vars, ASSISTANT_EFFORT: 'medium' })[name]).effort, 'medium');
});

test('настройки: OpenAI и дневной лимит', () => {
  const config = readConfig(
    (name) => ({ ASSISTANT_PROVIDER: 'openai', OPENAI_API_KEY: 'sk', ASSISTANT_DAILY_LIMIT: '20' })[name],
  );
  assert.deepEqual(config, { provider: 'openai', apiKey: 'sk', model: 'gpt-5.4-mini', effort: null, dailyLimit: 20 });
  assert.equal(readConfig((name) => ({ ASSISTANT_DAILY_LIMIT: 'много' })[name]).dailyLimit, 50);
});

test('настройки: Gemini — бесплатная Flash-Lite по умолчанию, ключ GEMINI_API_KEY', () => {
  const config = readConfig((name) => ({ ASSISTANT_PROVIDER: ' gemini ', GEMINI_API_KEY: 'AIza' })[name]);
  assert.deepEqual(config, { provider: 'gemini', apiKey: 'AIza', model: 'gemini-3.5-flash-lite', effort: null, dailyLimit: 50 });
  assert.equal(readConfig((name) => ({ ASSISTANT_PROVIDER: 'gemini', OPENAI_API_KEY: 'sk' })[name]).provider, null);
});
