// Тесты функции без Supabase и нейросети: `npm run test:functions` в mobile/
// (или `deno test` здесь). node:test понимают и Node, и Deno.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handleAssistant, type HandlerDeps } from './handler.ts';
import type { Completion, CompletionInput, Provider } from './provider.ts';

const TOOLS = [{ name: 'search_products', description: 'Search', input_schema: { type: 'object', properties: {} } }];

const request = (body: unknown, method = 'POST') =>
  new Request('https://example.test/functions/v1/assistant', {
    method,
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });

const question = (text = 'Шоколад без пальмового масла') => ({
  v: 1,
  lang: 'ru',
  tools: TOOLS,
  messages: [{ role: 'user', text }],
});

function fakeProvider(result: Completion): Provider & { inputs: CompletionInput[] } {
  const inputs: CompletionInput[] = [];
  return {
    name: 'fake',
    inputs,
    async complete(input) {
      inputs.push(input);
      return result;
    },
  };
}

function deps(over: Partial<HandlerDeps> = {}): HandlerDeps & { used: string[] } {
  const used: string[] = [];
  return {
    userId: 'user-1',
    provider: fakeProvider({ kind: 'ok', message: { text: 'Ответ', calls: [], raw: { provider: 'fake', model: 'm', content: [] } } }),
    dailyLimit: 50,
    useRequest: async (userId) => {
      used.push(userId);
      return 49;
    },
    used,
    ...over,
  };
}

const read = async (response: Response) => ({ status: response.status, body: await response.json() });

test('ответ модели уходит приложению вместе с остатком лимита', async () => {
  const provider = fakeProvider({
    kind: 'ok',
    message: {
      text: '',
      calls: [{ id: 'c1', name: 'search_products', input: { query: 'шоколад' } }],
      raw: { provider: 'fake', model: 'm', content: [] },
    },
  });
  const d = deps({ provider });
  const { status, body } = await read(await handleAssistant(request(question()), d));

  assert.equal(status, 200);
  assert.equal(body.v, 1);
  assert.equal(body.remaining, 49);
  assert.deepEqual(body.message.calls, [{ id: 'c1', name: 'search_products', input: { query: 'шоколад' } }]);
  assert.deepEqual(d.used, ['user-1']);
  // Системный промпт — серверный, на языке запроса; инструменты — те, что прислало приложение.
  assert.match(provider.inputs[0].system, /Reply in Russian/);
  assert.match(provider.inputs[0].system, /Do not diagnose/);
  assert.deepEqual(provider.inputs[0].tools, TOOLS);
});

test('без ключа — not_configured, и лимит не тратится', async () => {
  const d = deps({ provider: null });
  const { status, body } = await read(await handleAssistant(request(question()), d));
  assert.equal(status, 503);
  assert.deepEqual(body, { error: 'not_configured' });
  assert.deepEqual(d.used, []);
});

test('лимит исчерпан — 429 с числом лимита, модель не вызывается', async () => {
  const provider = fakeProvider({ kind: 'refusal' });
  const { status, body } = await read(
    await handleAssistant(request(question()), deps({ provider, dailyLimit: 30, useRequest: async () => null })),
  );
  assert.equal(status, 429);
  assert.deepEqual(body, { error: 'limit', limit: 30 });
  assert.equal(provider.inputs.length, 0);
});

test('без пользователя — 401', async () => {
  const { status } = await read(await handleAssistant(request(question()), deps({ userId: null })));
  assert.equal(status, 401);
});

test('кривые запросы отсекаются до модели и до счётчика', async () => {
  const cases: unknown[] = [
    'строка',
    { ...question(), v: 2 },
    { ...question(), lang: 'de' },
    { ...question(), messages: [] },
    { ...question(), messages: [{ role: 'assistant', text: 'я первый', calls: [] }] },
    { ...question(), messages: [{ role: 'user', text: 'x'.repeat(5000) }] },
    { ...question(), tools: [{ name: 'DROP TABLE', description: '', input_schema: {} }] },
    {
      ...question(),
      messages: [
        { role: 'user', text: 'вопрос' },
        { role: 'assistant', text: 'ответ', calls: [] },
      ],
    },
  ];
  for (const body of cases) {
    const d = deps();
    const { status, body: reply } = await read(await handleAssistant(request(body), d));
    assert.equal(status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(reply.error, 'bad_request');
    assert.deepEqual(d.used, []);
  }
});

test('слишком большой запрос — 413', async () => {
  const huge = { ...question(), tools: TOOLS, messages: [{ role: 'user', text: 'a' }], pad: 'x'.repeat(300 * 1024) };
  const { status } = await read(await handleAssistant(request(huge), deps()));
  assert.equal(status, 413);
});

test('только POST', async () => {
  const { status } = await read(await handleAssistant(request(null, 'GET'), deps()));
  assert.equal(status, 405);
});

test('ошибки провайдера превращаются в коды, понятные приложению', async () => {
  const expectations: [Completion, number, string][] = [
    [{ kind: 'refusal' }, 422, 'refusal'],
    [{ kind: 'error', error: 'config', detail: 'invalid x-api-key' }, 503, 'not_configured'],
    [{ kind: 'error', error: 'busy', detail: 'overloaded' }, 503, 'busy'],
    [{ kind: 'error', error: 'bad_request', detail: 'bad history' }, 400, 'bad_request'],
    [{ kind: 'error', error: 'provider', detail: 'socket hang up' }, 502, 'provider'],
  ];
  for (const [result, status, error] of expectations) {
    const logged: string[] = [];
    const reply = await read(
      await handleAssistant(request(question()), deps({ provider: fakeProvider(result), log: (m) => logged.push(m) })),
    );
    assert.equal(reply.status, status);
    assert.equal(reply.body.error, error);
    if (result.kind === 'error') assert.equal(logged.length, 1);
  }
});

test('сломанный счётчик — busy, а не падение функции', async () => {
  const { status, body } = await read(
    await handleAssistant(
      request(question()),
      deps({
        useRequest: async () => {
          throw new Error('function use_assistant_request does not exist');
        },
      }),
    ),
  );
  assert.equal(status, 503);
  assert.deepEqual(body, { error: 'busy' });
});
