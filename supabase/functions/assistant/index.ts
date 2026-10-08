// Edge Function `assistant` — тонкий прокси между приложением и нейросетью.
//
// - Пускает только вошедших: JWT проверяют шлюз (verify_jwt) и обёртка withSupabase.
// - Считает дневной лимит в assistant_usage (функция use_assistant_request, ключом service_role).
// - Провайдер и ключ — из секретов: ASSISTANT_PROVIDER = anthropic | openai | gemini и ANTHROPIC_API_KEY,
//   OPENAI_API_KEY или GEMINI_API_KEY. Ключа нет — отвечает not_configured, и приложение отвечает само.
// - Инструменты выполняет телефон: функция лишь передаёт модели их описания и результаты.
//
// Развёртывание и секреты — supabase/README.md, раздел «Ассистент».

import { withSupabase } from 'npm:@supabase/server@1.8.1';

import { anthropicProvider } from './anthropic.ts';
import { readConfig } from './config.ts';
import { handleAssistant } from './handler.ts';
import { chatProvider } from './openai.ts';
import type { Provider } from './provider.ts';

// Секреты читаются при каждом запросе: `supabase secrets set` действует без повторного развёртывания.
function provider(): { provider: Provider | null; dailyLimit: number } {
  const config = readConfig((name) => Deno.env.get(name));
  if (!config.provider || !config.apiKey) return { provider: null, dailyLimit: config.dailyLimit };
  return {
    provider:
      config.provider === 'anthropic'
        ? anthropicProvider(config.apiKey, config.model, config.effort)
        : chatProvider(config.provider, config.apiKey, config.model),
    dailyLimit: config.dailyLimit,
  };
}

export default {
  fetch: withSupabase({ auth: 'user', cors: 'default' }, (req, ctx) => {
    const { provider: selected, dailyLimit } = provider();
    return handleAssistant(req, {
      userId: ctx.userClaims?.id ?? null,
      provider: selected,
      dailyLimit,
      useRequest: async (userId) => {
        const { data, error } = await ctx.supabaseAdmin.rpc('use_assistant_request', { p_user: userId, p_limit: dailyLimit });
        if (error) throw error;
        return data === null ? null : Math.max(0, dailyLimit - Number(data));
      },
      log: (message, detail) => console.error(message, detail),
    });
  }),
};
