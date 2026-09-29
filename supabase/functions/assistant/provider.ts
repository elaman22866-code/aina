// Общий интерфейс провайдера нейросети: функция не знает, Anthropic за ним или OpenAI.

import type { AssistantMessage, ToolSpec, WireMessage } from './protocol.ts';

export type CompletionInput = { system: string; tools: ToolSpec[]; messages: WireMessage[] };

export type Completion =
  | { kind: 'ok'; message: AssistantMessage }
  | { kind: 'refusal' }
  /**
   * busy — перегрузка или лимит провайдера, стоит повторить позже;
   * config — неверный ключ или модель: это настройка, а не сбой;
   * bad_request — провайдер не принял историю разговора;
   * provider — прочие сбои и сеть.
   */
  | { kind: 'error'; error: 'busy' | 'config' | 'bad_request' | 'provider'; detail: string };

export type Provider = {
  name: string;
  complete(input: CompletionInput): Promise<Completion>;
};
