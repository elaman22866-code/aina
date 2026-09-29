// Протокол между приложением и функцией. Копия типов — mobile/src/lib/assistant/protocol.ts,
// меняются вместе. Здесь же проверка запроса: всё, что пришло из сети, считаем чужим.

export const PROTOCOL_VERSION = 1;

export const LANGS = ['ru', 'kk', 'en'] as const;
export type Lang = (typeof LANGS)[number];

export type ToolSpec = { name: string; description: string; input_schema: Record<string, unknown> };
export type ToolCall = { id: string; name: string; input: Record<string, unknown> };
export type ToolResult = { id: string; content: string; isError?: boolean };
/** Ответ модели как есть — приложение хранит его и возвращает без изменений. */
export type RawTurn = { provider: string; model: string; content: unknown };

export type WireMessage =
  | { role: 'user'; text: string }
  | { role: 'assistant'; text: string; calls: ToolCall[]; raw?: RawTurn }
  | { role: 'tool'; results: ToolResult[] };

export type AssistantRequest = { v: number; lang: Lang; tools: ToolSpec[]; messages: WireMessage[] };

export type AssistantMessage = { text: string; calls: ToolCall[]; raw: RawTurn };

// Пределы — с запасом для настоящего разговора и без места для злоупотребления.
export const LIMITS = {
  bodyBytes: 256 * 1024,
  messages: 80,
  tools: 8,
  toolsBytes: 24 * 1024,
  userText: 2000,
  assistantText: 12_000,
  calls: 8,
  resultBytes: 32 * 1024,
} as const;

type Parsed = { ok: true; request: AssistantRequest } | { ok: false; reason: string };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max;

export function parseRequest(body: unknown): Parsed {
  if (!isObject(body)) return { ok: false, reason: 'body must be a JSON object' };
  if (body.v !== PROTOCOL_VERSION) return { ok: false, reason: `unsupported protocol version ${String(body.v)}` };
  if (!LANGS.includes(body.lang as Lang)) return { ok: false, reason: 'lang must be ru, kk or en' };

  const tools = body.tools;
  if (!Array.isArray(tools) || tools.length > LIMITS.tools) return { ok: false, reason: 'tools must be an array' };
  if (JSON.stringify(tools).length > LIMITS.toolsBytes) return { ok: false, reason: 'tools are too large' };
  for (const tool of tools) {
    if (!isObject(tool) || !isString(tool.name, 64) || !/^[a-z_]+$/.test(tool.name)) return { ok: false, reason: 'bad tool name' };
    if (!isString(tool.description, 2000) || !isObject(tool.input_schema)) return { ok: false, reason: `bad tool ${tool.name}` };
  }

  const messages = body.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > LIMITS.messages) {
    return { ok: false, reason: `messages must be an array of 1-${LIMITS.messages}` };
  }
  for (const [index, message] of messages.entries()) {
    const reason = checkMessage(message);
    if (reason) return { ok: false, reason: `messages[${index}]: ${reason}` };
  }
  if ((messages[0] as WireMessage).role !== 'user') return { ok: false, reason: 'the first message must be from the user' };
  // Модель отвечает на вопрос или на результаты инструментов — не на свою же реплику.
  if ((messages[messages.length - 1] as WireMessage).role === 'assistant') {
    return { ok: false, reason: 'the last message must be a question or tool results' };
  }

  return { ok: true, request: body as AssistantRequest };
}

function checkMessage(message: unknown): string | null {
  if (!isObject(message)) return 'not an object';
  switch (message.role) {
    case 'user':
      return isString(message.text, LIMITS.userText) && message.text.trim() ? null : 'text is empty or too long';
    case 'assistant': {
      if (!isString(message.text, LIMITS.assistantText)) return 'text is too long';
      const calls = message.calls;
      if (!Array.isArray(calls) || calls.length > LIMITS.calls) return 'calls must be an array';
      for (const call of calls) {
        if (!isObject(call) || !isString(call.id, 128) || !isString(call.name, 64) || !isObject(call.input)) return 'bad tool call';
      }
      if (message.raw !== undefined) {
        const raw = message.raw;
        if (!isObject(raw) || !isString(raw.provider, 32) || !isString(raw.model, 128)) return 'bad raw turn';
      }
      return null;
    }
    case 'tool': {
      const results = message.results;
      if (!Array.isArray(results) || !results.length || results.length > LIMITS.calls) return 'results must be a non-empty array';
      for (const result of results) {
        if (!isObject(result) || !isString(result.id, 128) || !isString(result.content, LIMITS.resultBytes)) return 'bad tool result';
      }
      return null;
    }
    default:
      return 'unknown role';
  }
}
