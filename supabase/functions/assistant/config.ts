// Настройки ассистента из секретов Supabase (`supabase secrets set …`, см. supabase/README.md).
// Ключ нейросети живёт только здесь — в приложение он не попадает никогда.

export type ProviderName = 'anthropic' | 'openai' | 'gemini';
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

const PROVIDERS: readonly ProviderName[] = ['anthropic', 'openai', 'gemini'];

export type Config = {
  /** null — нейросеть не настроена: функция отвечает «not_configured», приложение отвечает само */
  provider: ProviderName | null;
  apiKey: string | null;
  model: string;
  /** Уровень усилий модели Claude; null — не передавать (не все модели его принимают) */
  effort: Effort | null;
  /** Вызовов модели на пользователя в день. Вопрос с поиском — обычно два вызова. */
  dailyLimit: number;
};

// У Gemini бесплатный уровень: у Flash-Lite дневной запас запросов намного больше, чем у Flash.
const DEFAULT_MODEL: Record<ProviderName, string> = {
  anthropic: 'claude-opus-5',
  openai: 'gpt-5.4-mini',
  gemini: 'gemini-3.5-flash-lite',
};
const KEY_NAME: Record<ProviderName, string> = {
  anthropic: 'ANTHROPIC_API_KEY',
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
};
const EFFORTS: readonly Effort[] = ['low', 'medium', 'high', 'xhigh', 'max'];
const DEFAULT_DAILY_LIMIT = 50;

export function readConfig(env: (name: string) => string | undefined): Config {
  const name = env('ASSISTANT_PROVIDER')?.trim().toLowerCase() as ProviderName | undefined;
  const provider: ProviderName | null = name && PROVIDERS.includes(name) ? name : null;
  const apiKey = provider ? env(KEY_NAME[provider])?.trim() || null : null;
  const customModel = env('ASSISTANT_MODEL')?.trim() || null;

  // Короткие ответы по готовым данным — работа для низкого уровня усилий: быстрее и дешевле.
  // Для своей модели уровень передаём, только если его задали явно: Haiku 4.5, например, его не принимает.
  const effortName = env('ASSISTANT_EFFORT')?.trim().toLowerCase() as Effort | undefined;
  const effort = effortName && EFFORTS.includes(effortName) ? effortName : provider === 'anthropic' && !customModel ? 'low' : null;

  const limit = Number.parseInt(env('ASSISTANT_DAILY_LIMIT') ?? '', 10);
  return {
    provider: provider && apiKey ? provider : null,
    apiKey,
    model: customModel ?? (provider ? DEFAULT_MODEL[provider] : ''),
    effort: provider === 'anthropic' ? effort : null,
    dailyLimit: Number.isFinite(limit) && limit >= 1 ? Math.min(limit, 10_000) : DEFAULT_DAILY_LIMIT,
  };
}
