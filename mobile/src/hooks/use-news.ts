import { useCallback, useEffect, useState } from 'react';

import { cachedNews, NEWS_STALE_MS, type NewsFeed, refreshNews } from '@/lib/news';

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

/** Загрузка сорвалась целиком: прежние новости остаются, а причина видна (в разработке — в журнале). */
function failed(previous: NewsFeed | null, error: unknown): NewsFeed {
  const message = error instanceof Error ? error.message : String(error);
  if (__DEV__) console.warn(`[news] лента не загрузилась: ${message}`);
  return { items: previous?.items ?? [], fetchedAt: previous?.fetchedAt ?? null, offline: true, error: message };
}
