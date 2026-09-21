// Офлайн-каталог товаров Казахстана, вшитый в сборку: сканер находит состав без сети.
// Файл assets/catalog.json собирается скриптом kz-food-db/export_mobile_catalog.py.

import bundled from '../../assets/catalog.json';

import { normalizeBarcode } from './barcode';
import type { OffProduct } from './off';

export type CatalogExport = {
  generated_at: string;
  count: number;
  license: string;
  products: OffProduct[];
};

export const BUNDLED_CATALOG = bundled as CatalogExport;

let index: Map<string, OffProduct> | null = null;

/** Ищет товар в переданном списке. Вынесено отдельно, чтобы можно было проверить тестом. */
export function findInCatalog(barcode: string, products: OffProduct[]): OffProduct | null {
  const normalized = normalizeBarcode(barcode) ?? barcode;
  return products.find((p) => p.barcode === normalized) ?? null;
}

/** Товар из вшитого каталога по штрихкоду. Индекс строится один раз при первом обращении. */
export function bundledProduct(barcode: string): OffProduct | null {
  index ??= new Map(BUNDLED_CATALOG.products.map((p) => [p.barcode, p]));
  const normalized = normalizeBarcode(barcode) ?? barcode;
  return index.get(normalized) ?? null;
}
