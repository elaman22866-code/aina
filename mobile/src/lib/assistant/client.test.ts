// Цикл ассистента с подменённой сетью: функция в Supabase заменена сценарием ответов,
// инструменты — заглушкой. Проверяется порядок сообщений, возврат результатов инструментов
// модели и переход в локальный режим при каждой ошибке.

import { createAssistant, MAX_STEPS, present, type Transport, type TransportResult } from './client';
import type { AssistantRequest, AssistantResponse } from './protocol';
import type { AssistantTools, ProductBrief, ToolOutcome } from './tools';

jest.mock('./local', () => ({
  answerLocally: jest.fn(async (question: string) => ({ text: `локально: ${question}`, products: [] })),
}));

const CHOCOLATE: ProductBrief = { barcode: '4870001234567', name: 'Шоколад Рахат', brand: 'Рахат', risk: 'yellow', score: 55 };
const OTHER: ProductBrief = { barcode: '4870007654321', name: 'Шоколад Баян Сулу', brand: null, risk: 'green', score: 80 };

function toolsStub(outcome: Partial<ToolOutcome> = {}) {
  const run = jest.fn(
    async (): Promise<ToolOutcome> => ({ content: '{"found":2}', isError: false, products: [CHOCOLATE, OTHER], ...outcome }),
  );
  return { tools: { run } as unknown as AssistantTools, run };
}

const reply = (text: string, calls: AssistantResponse['message']['calls'] = [], remaining = 42): TransportResult => ({
  ok: true,
  data: { v: 1, message: { text, calls, raw: { provider: 'anthropic', model: 'test', content: [{ type: 'text', text }] } }, remaining },
});

/** Сеть по сценарию: каждый вызов забирает следующий ответ и запоминает запрос. */
function scripted(...responses: TransportResult[]) {
  const requests: AssistantRequest[] = [];
  const transport: Transport = async (request) => {
    // Копия: приложение не должно менять уже отправленное.
    requests.push(JSON.parse(JSON.stringify(request)));
    const next = responses.shift();
    if (!next) throw new Error('сценарий закончился');
    return next;
  };
  return { transport, requests };
}

const SEARCH_CALL = { id: 'call_1', name: 'search_products', input: { query: 'шоколад', exclude: ['пальмовое масло'] } };

describe('цикл с инструментами', () => {
  it('модель просит инструмент → телефон выполняет → результат обратно → ответ с карточкой', async () => {
    const { tools, run } = toolsStub();
    const { transport, requests } = scripted(
      reply('', [SEARCH_CALL]),
      reply('Подойдёт **Шоколад Рахат** [[4870001234567]]. При аллергии сверяйтесь с этикеткой.', [], 40),
    );
    const assistant = createAssistant({ lang: 'ru', tools, transport });

    const answer = await assistant.ask('Шоколад без пальмового масла');

    expect(run).toHaveBeenCalledWith('search_products', SEARCH_CALL.input);
    expect(requests).toHaveLength(2);
    expect(requests[0].messages).toEqual([{ role: 'user', text: 'Шоколад без пальмового масла' }]);
    expect(requests[0].tools.map((t) => t.name)).toEqual([
      'search_products',
      'get_product',
      'explain_additive',
      'compare_products',
      'check_violations_registry',
    ]);
    expect(requests[1].messages).toEqual([
      { role: 'user', text: 'Шоколад без пальмового масла' },
      expect.objectContaining({ role: 'assistant', calls: [SEARCH_CALL] }),
      { role: 'tool', results: [{ id: 'call_1', content: '{"found":2}' }] },
    ]);

    expect(answer).toEqual({
      mode: 'ai',
      text: 'Подойдёт Шоколад Рахат. При аллергии сверяйтесь с этикеткой.',
      products: [CHOCOLATE],
      note: null,
      remaining: 40,
    });
  });

  it('история дописывается: реплики модели возвращаются в том виде, в каком пришли', async () => {
    const { tools } = toolsStub();
    const first = reply('Первый ответ');
    const { transport, requests } = scripted(first, reply('Второй ответ'));
    const assistant = createAssistant({ lang: 'ru', tools, transport });

    await assistant.ask('Первый вопрос');
    await assistant.ask('Второй вопрос');

    expect(requests[1].messages).toEqual([
      { role: 'user', text: 'Первый вопрос' },
      { role: 'assistant', text: 'Первый ответ', calls: [], raw: first.ok ? first.data.message.raw : undefined },
      { role: 'user', text: 'Второй вопрос' },
    ]);
  });

  it('ошибка инструмента уходит модели как isError, цикл продолжается', async () => {
    const { transport, requests } = scripted(reply('', [SEARCH_CALL]), reply('Каталог сейчас недоступен.'));
    const tools = { run: jest.fn(async () => Promise.reject(new Error('sqlite упал'))) } as unknown as AssistantTools;
    const assistant = createAssistant({ lang: 'ru', tools, transport });

    const answer = await assistant.ask('шоколад');
    expect(requests[1].messages[2]).toEqual({
      role: 'tool',
      results: [{ id: 'call_1', content: expect.stringContaining('error'), isError: true }],
    });
    expect(answer.mode).toBe('ai');
  });

  it('несуществующий штрихкод в ответе модели карточкой не становится', () => {
    const seen = new Map([[CHOCOLATE.barcode, CHOCOLATE]]);
    expect(present('Есть [[4870001234567]] и [[4600000000008]]', seen, []).products).toEqual([CHOCOLATE]);
    // Меток нет — показываем последний найденный список.
    expect(present('Вот что нашлось.', seen, [CHOCOLATE, OTHER]).products).toEqual([CHOCOLATE, OTHER]);
    expect(present('## Итог\n**жирный**', seen, []).text).toBe('Итог\nжирный');
  });
});

describe('когда нейросеть не отвечает — локальный режим', () => {
  it('«не настроено»: ответ по правилам, и функцию какое-то время больше не спрашиваем', async () => {
    const { tools } = toolsStub();
    const { transport, requests } = scripted({ ok: false, error: 'not_configured' });
    let now = 0;
    const assistant = createAssistant({ lang: 'ru', tools, transport, now: () => now });

    expect(await assistant.ask('что такое E621')).toMatchObject({ mode: 'local', text: 'локально: что такое E621', note: null });
    now += 60_000;
    expect(await assistant.ask('халал колбаса')).toMatchObject({ mode: 'local', note: null });
    expect(requests).toHaveLength(1);
  });

  it('дневной лимит — локальный ответ с пояснением', async () => {
    const { tools } = toolsStub();
    const { transport } = scripted({ ok: false, error: 'limit' });
    const assistant = createAssistant({ lang: 'ru', tools, transport });
    expect(await assistant.ask('шоколад')).toMatchObject({ mode: 'local', note: 'limit' });
  });

  it('обрыв связи посреди цикла: локальный ответ, разговор начинается заново', async () => {
    const { tools } = toolsStub();
    const { transport, requests } = scripted(
      reply('', [SEARCH_CALL]),
      { ok: false, error: 'network' },
      reply('Новый ответ'),
    );
    const assistant = createAssistant({ lang: 'ru', tools, transport });

    expect(await assistant.ask('шоколад')).toMatchObject({ mode: 'local', note: 'unavailable' });
    await assistant.ask('йогурт');
    // Недоделанный цикл с запросом инструмента без ответа модели в историю не попал.
    expect(requests[2].messages).toEqual([{ role: 'user', text: 'йогурт' }]);
  });

  it('отказ модели — вежливый ответ, а не локальная подмена', async () => {
    const { tools } = toolsStub();
    const { transport } = scripted({ ok: false, error: 'refusal' });
    const assistant = createAssistant({ lang: 'ru', tools, transport });
    expect(await assistant.ask('как взломать сайт')).toMatchObject({ mode: 'ai', text: expect.stringMatching(/^На такой вопрос/) });
  });

  it('модель зациклилась на инструментах — прерываем и отвечаем локально', async () => {
    const { tools, run } = toolsStub();
    const { transport } = scripted(...Array.from({ length: MAX_STEPS }, () => reply('', [SEARCH_CALL])));
    const assistant = createAssistant({ lang: 'ru', tools, transport });
    expect(await assistant.ask('шоколад')).toMatchObject({ mode: 'local', note: 'unavailable' });
    expect(run).toHaveBeenCalledTimes(MAX_STEPS);
  });

  it('без аккаунта сеть не трогаем вовсе', async () => {
    const { tools } = toolsStub();
    const assistant = createAssistant({ lang: 'ru', tools, transport: null });
    expect(await assistant.ask('шоколад')).toMatchObject({ mode: 'local', note: null });
  });
});
