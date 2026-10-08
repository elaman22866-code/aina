import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { cachedNews, NEWS_STALE_MS, type NewsFeed, newsSeenAt, refreshNews } from '@/lib/news';

/**
 * Лента новостей: сначала сохранённая (сразу, без сети), затем свежая, если сохранённой больше
 * получаса. `refresh` — по жесту «потянуть вниз».
 */
export function useNews() {
  const [feed, setFeed] = useState<NewsFeed | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const saved = await cachedNews();
      if (!alive) return;
      if (saved) setFeed(saved);
      if (saved?.fetchedAt && Date.now() - saved.fetchedAt < NEWS_STALE_MS) return;
      setLoading(true);
      const fresh = await refreshNews().catch((error: unknown) => failed(saved, error));
      if (!alive) return;
      setFeed(fresh);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    const fresh = await refreshNews().catch((error: unknown) => failed(feed, error));
    setFeed(fresh);
    setLoading(false);
  }, [feed]);

  return { feed, loading, refresh };
}

/**
 * Когда ленту открывали последний раз (`seenAt`, `null` — ни разу) и «сейчас» для подписей «сегодня»
 * и «вчера». Оба берутся, когда экран на виду, а не при каждой отрисовке: вернулись из ленты — счётчик
 * непрочитанных уже пуст. `null` — ещё не прочитали.
 */
export function useNewsSeen() {
  const [state, setState] = useState<{ seenAt: number | null; now: number } | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      newsSeenAt().then((seenAt) => {
        if (alive) setState({ seenAt, now: Date.now() });
      });
      return () => {
        alive = false;
      };
    }, []),
  );
  return state;
}

/** Загрузка сорвалась целиком: прежние новости остаются, а причина видна (в разработке — в журнале). */
function failed(previous: NewsFeed | null, error: unknown): NewsFeed {
  const message = error instanceof Error ? error.message : String(error);
  if (__DEV__) console.warn(`[news] лента не загрузилась: ${message}`);
  return { items: previous?.items ?? [], fetchedAt: previous?.fetchedAt ?? null, offline: true, error: message };
}
