// Версии офлайн-каталога: «2026-10-12-14978» — дата сборки и число товаров (export_mobile_catalog.py).
// Чистые функции без файлов и сети — их проверяет catalog-version.test.ts.

const VERSION = /^(\d{4}-\d{2}-\d{2})-(\d+)$/;

/**
 * Новее ли каталог `candidate`, чем `installed`. Сравниваем дату сборки: скачанный каталог за 20 октября
 * новее вшитого за 12-е, а вшитый не должен затирать скачанный. В тот же день — новее любая другая
 * сборка: каталог пересобрали. Непонятная версия новее только если отличается от установленной.
 */
export function isNewerCatalog(candidate: string, installed: string | null): boolean {
  if (!installed) return true;
  if (candidate === installed) return false;
  const a = VERSION.exec(candidate);
  const b = VERSION.exec(installed);
  if (!a || !b) return true;
  return a[1] >= b[1];
}

/**
 * Откуда скачивать свежий каталог: свой адрес (EXPO_PUBLIC_CATALOG_URL) или публичная папка `catalog`
 * в Supabase Storage проекта. null — ни того ни другого: обновляется только со сборкой.
 */
export function catalogBaseUrl(own: string | null | undefined, supabaseUrl: string | null | undefined): string | null {
  const custom = own?.trim();
  if (custom) return custom.endsWith('/') ? custom : `${custom}/`;
  const supabase = supabaseUrl?.trim().replace(/\/$/, '');
  return supabase ? `${supabase}/storage/v1/object/public/catalog/` : null;
}

/** Дата сборки каталога из версии «2026-10-12-14994» → «12.10.2026» (последнее число — сколько в нём товаров). */
export function catalogDate(version: string): string {
  const [y, m, d] = version.split('-');
  return y && m && d ? `${d}.${m}.${y}` : version;
}
