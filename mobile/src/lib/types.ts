import type { Risk } from '@/constants';

// Зеркало JSON из backend: app/domain/presenter.py и app/services/products.build_card.

export type IngredientMatch = {
  kind: 'additive' | 'ingredient';
  key: string;
  name: string;
  explanation: string | null;
  method: 'e_code' | 'alias' | 'fuzzy' | 'none';
  confidence: number | null;
  allergens: string[];
};

export type Ingredient = {
  text: string;
  name: string;
  function_label: string | null;
  percent: number | null;
  /** null — составной ингредиент без собственного совпадения, оценивается по вложенным */
  risk: Risk | null;
  match: IngredientMatch | null;
  children: Ingredient[];
};

export type Highlight = {
  kind: 'additive' | 'ingredient';
  id: number;
  key: string;
  risk: Risk;
  name: string;
  explanation: string | null;
};

export type Classification = {
  score: number | null;
  overall: Risk;
  counts: Partial<Record<Risk, number>>;
  coverage: number;
  highlights: Highlight[];
};

export type Allergens = { contains: string[]; may_contain: string[] };

/** Пищевая ценность на 100 г. null у любого поля — значения в источнике нет. */
export type Nutriments = {
  energyKcal: number | null;
  proteins: number | null;
  fat: number | null;
  saturatedFat: number | null;
  carbohydrates: number | null;
  sugars: number | null;
  fiber: number | null;
  salt: number | null;
};

/**
 * Что известно о товаре сверх состава: пищевая ценность, Nutri-Score, NOVA, халал,
 * продаётся ли в Казахстане. Приходит из каталога в сборке; у многих товаров пусто —
 * тогда плашки не показываем, а не рисуем «нет данных» на пустом месте.
 */
export type CatalogFacts = {
  nutriments: Nutriments | null;
  nutriscore: string | null;
  novaGroup: number | null;
  isHalal: boolean;
  halalCert: string | null;
  onKzShelf: boolean;
  /** Производитель из каталога; в карточках, сохранённых до его появления, поля нет */
  manufacturer?: string | null;
};

export type Analysis = {
  classification: Classification;
  ingredients: Ingredient[];
  allergens: Allergens;
  dictionary_version: string;
  parser_version?: number;
};

export type ProductCard = {
  id: string;
  barcode: string | null;
  name: string | null;
  brand: string | null;
  quantity: string | null;
  /** local — продукт сфотографирован и сохранён только на этом телефоне */
  source: 'off' | 'submission' | 'manual' | 'local';
  images: Partial<Record<'front' | 'ingredients' | 'nutrition', string>>;
  classification: Classification;
  ingredients: Ingredient[];
  ingredients_text: string | null;
  allergens: Allergens;
  dictionary_version: string;
  lookup_ms?: number;
  /** Аллергены из разметки Open Food Facts: сохраняются отдельно, чтобы пересчёт состава их не терял */
  source_allergens?: Allergens;
  /** Есть только у товаров из каталога Казахстана */
  facts?: CatalogFacts;
};

export type BarcodeLookup =
  | { found: true; card: ProductCard }
  | { found: false; barcode: string; pending_submission: boolean; preview: Analysis | null };

export type ProductSummary = {
  id: string;
  barcode: string | null;
  name: string | null;
  brand: string | null;
  score: number | null;
  /** null — состав ещё не разобран (товар каталога в поиске): оценка появится в карточке */
  overall: Risk | null;
  /** Фото товара, если есть (каталог, кэш карточки); сервер его не присылает */
  image?: string | null;
};

export type DictionaryEntry = {
  id: number;
  key: string;
  name: Record<string, string>;
  risk: Risk;
  rationale: Record<string, string>;
  allergens: string[];
  aliases: string[];
};

export type DictionaryExport = {
  version: string;
  additives: DictionaryEntry[];
  ingredients: DictionaryEntry[];
  allergens: { code: string; name: Record<string, string>; off_tag?: string | null }[];
};

/** Сохранённый товар. Живёт на телефоне и работает без аккаунта; `synced` — уже уехал в облако. */
export type FavoriteRow = {
  barcode: string;
  product_id: string | null;
  name: string | null;
  score: number | null;
  risk: Risk | null;
  added_at: string;
  synced: boolean;
};

export type ScanRecord = {
  id: string;
  mode: 'barcode' | 'ocr';
  barcode: string | null;
  product_id: string | null;
  submission_id: string | null;
  name: string | null;
  score: number | null;
  risk: Risk | null;
  recognition_ms: number | null;
  scanned_at: string;
  synced: boolean;
};
