// Избранное. Источник правды — телефон: список работает без сети и без аккаунта.
// Если аккаунт есть, изменение уходит в облако; не ушло — строка остаётся неотправленной
// и уедет при следующем входе или следующем переключении.

import { addFavorite as cloudAdd, removeFavorite as cloudRemove } from './cloud';
import {
  addFavoriteRow,
  isFavorite,
  markFavoritesSynced,
  removeFavoriteRow,
  unsyncedFavorites,
} from './db';
import type { FavoriteRow, ProductCard } from './types';

export type { FavoriteRow };
// Реэкспорт, а не `const x = y`: живая ссылка не зависит от порядка загрузки модулей.
export { isFavorite as hasFavorite, listFavoriteRows as listFavorites } from './db';

/** Переключает избранное и возвращает новое состояние. */
export async function toggleFavorite(card: ProductCard, userId: string | null): Promise<boolean> {
  const barcode = card.barcode;
  if (!barcode) return false;

  if (await isFavorite(barcode)) {
    await removeFavoriteRow(barcode);
    if (userId) await cloudRemove(userId, barcode).catch(() => {});
    return false;
  }

  await addFavoriteRow({
    barcode,
    product_id: card.id,
    name: card.name,
    score: card.classification.score,
    risk: card.classification.overall,
  });
  if (userId) {
    await cloudAdd(userId, barcode, card.name)
      .then(() => markFavoritesSynced([barcode]))
      .catch(() => {});
  }
  return true;
}

/** Отправляет в облако всё, что накопилось без аккаунта. Вызывается после входа. */
export async function pushFavorites(userId: string): Promise<number> {
  const pending = await unsyncedFavorites();
  const sent: string[] = [];
  for (const row of pending) {
    try {
      await cloudAdd(userId, row.barcode, row.name);
      sent.push(row.barcode);
    } catch {
      break; // сеть пропала — остальные подождут следующего раза
    }
  }
  await markFavoritesSynced(sent);
  return sent.length;
}
