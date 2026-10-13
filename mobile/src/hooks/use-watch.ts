import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { catalogProduct } from '@/lib/catalog';
import { cachedCard, getMeta, listFavoriteRows, listScans, setMeta } from '@/lib/db';
import type { NewsItem } from '@/lib/news';
import { findProducers } from '@/lib/registry';
import {
  DEFAULT_ALERT_SETTINGS,
  newsAlerts,
  parseAlertSettings,
  registryAlerts,
  visibleAlerts,
  type AlertSettings,
  type WatchedProduct,
} from '@/lib/watch';

const DISMISSED_KEY = 'watch.dismissed';
const SETTINGS_KEY = 'alerts.settings';
/** Сколько последних сканов проверяем: дальше история — уже не «мои товары». */
const SCANS = 100;

/** Бренд и производитель товара: из сохранённой карточки, иначе из вшитого каталога. */
async function watched(barcode: string, name: string | null): Promise<WatchedProduct> {
  const card = await cachedCard({ barcode }).catch(() => null);
  if (card) return { barcode, name: card.name ?? name, brand: card.brand, manufacturer: card.facts?.manufacturer ?? null };
  const product = await catalogProduct(barcode).catch(() => null);
  return {
    barcode,
    name: name ?? product?.name.ru ?? null,
    brand: product?.brand ?? null,
    manufacturer: product?.manufacturer ?? null,
  };
}

async function readDismissed(): Promise<Set<string>> {
  try {
    return new Set(JSON.parse((await getMeta(DISMISSED_KEY)) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

/**
 * Предупреждения AINA Alert (`lib/watch.ts`): «Главная» показывает первые, экран `/alerts` — все.
 * Товары из истории и избранного перечитываются, когда экран снова на виду; новости — те, что уже
 * показывает лента. Скрытое предупреждение не возвращается, пока его не вернут на экране AINA Alert.
 */
export function useWatchAlerts(news: NewsItem[]) {
  const [products, setProducts] = useState<WatchedProduct[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<AlertSettings>(DEFAULT_ALERT_SETTINGS);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      (async () => {
        const [scans, favorites, hidden, saved] = await Promise.all([
          listScans(SCANS),
          listFavoriteRows(),
          readDismissed(),
          getMeta(SETTINGS_KEY).catch(() => null),
        ]);
        const names = new Map<string, string | null>();
        for (const row of [...favorites, ...scans]) if (row.barcode && !names.has(row.barcode)) names.set(row.barcode, row.name);
        const list = await Promise.all([...names].map(([barcode, name]) => watched(barcode, name)));
        if (alive) {
          setProducts(list);
          setDismissed(hidden);
          setSettings(parseAlertSettings(saved));
        }
      })().catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );

  const all = useMemo(() => [...registryAlerts(products, findProducers), ...newsAlerts(products, news)], [products, news]);
  const alerts = useMemo(() => visibleAlerts(all, settings, dismissed), [all, settings, dismissed]);
  /** Сколько из найденных сейчас скрыто — для кнопки «Вернуть скрытые». */
  const hidden = useMemo(() => all.filter((alert) => dismissed.has(alert.key)).length, [all, dismissed]);

  const dismiss = useCallback(async (key: string) => {
    const next = new Set([...(await readDismissed()), key]);
    setDismissed(next);
    await setMeta(DISMISSED_KEY, JSON.stringify([...next])).catch(() => {});
  }, []);

  const restore = useCallback(async () => {
    setDismissed(new Set());
    await setMeta(DISMISSED_KEY, '[]').catch(() => {});
  }, []);

  const update = useCallback(async (next: AlertSettings) => {
    setSettings(next);
    await setMeta(SETTINGS_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  return { alerts, hidden, dismiss, restore, settings, setSettings: update };
}
