// Обработка запроса ассистента. Сеть и база сюда передаются снаружи (index.ts), поэтому
// правила — проверка, лимит, коды ошибок — проверяются тестами без Supabase и нейросети.

import type { Provider } from './provider.ts';
import { systemPrompt } from './prompt.ts';
import { LIMITS, parseRequest, PROTOCOL_VERSION } from './protocol.ts';

export type HandlerDeps = {
  /** Пользователь из проверенного JWT; null — не вошёл */
  userId: string | null;
  /** null — ключ нейросети не задан */
  provider: Provider | null;
  dailyLimit: number;
  /**
   * Засчитывает один вызов модели. Возвращает, сколько вызовов осталось сегодня,
   * или null, если лимит уже исчерпан (тогда вызов не засчитан).
   */
  useRequest: (userId: string) => Promise<number | null>;
  log?: (message: string, detail?: unknown) => void;
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export async function handleAssistant(req: Request, deps: HandlerDeps): Promise<Response> {
  const log = deps.log ?? (() => {});
  if (req.method !== 'POST') return json({ error: 'bad_request', message: 'POST only' }, 405);
  if (!deps.userId) return json({ error: 'unauthorized' }, 401);

  const raw = await req.text();
  if (raw.length > LIMITS.bodyBytes) return json({ error: 'bad_request', message: 'request is too large' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: 'bad_request', message: 'body is not JSON' }, 400);
  }
  const parsed = parseRequest(body);
  if (!parsed.ok) return json({ error: 'bad_request', message: parsed.reason }, 400);

  // Без ключа отвечаем сразу и лимит не тратим: приложение перейдёт в локальный режим.
  if (!deps.provider) return json({ error: 'not_configured' }, 503);

  let remaining: number | null;
  try {
    remaining = await deps.useRequest(deps.userId);
  } catch (error) {
    // Скорее всего не применена миграция со счётчиком (supabase/README.md, раздел «Ассистент»).
    log('assistant usage counter failed', error);
    return json({ error: 'busy' }, 503);
  }
  if (remaining === null) return json({ error: 'limit', limit: deps.dailyLimit }, 429);

  const { request } = parsed;
  const result = await deps.provider.complete({
    system: systemPrompt(request.lang),
    tools: request.tools,
    messages: request.messages,
  });

  switch (result.kind) {
    case 'ok':
      return json({ v: PROTOCOL_VERSION, message: result.message, remaining });
    case 'refusal':
      return json({ error: 'refusal' }, 422);
    case 'error':
      log(`assistant provider ${deps.provider.name} failed: ${result.error}`, result.detail);
      if (result.error === 'config') return json({ error: 'not_configured' }, 503);
      if (result.error === 'busy') return json({ error: 'busy' }, 503);
      if (result.error === 'bad_request') return json({ error: 'bad_request', message: 'the provider rejected the conversation' }, 400);
      return json({ error: 'provider' }, 502);
  }
}
