// Kaspi.kz: только интерфейс на будущее. Публичного API для сторонних приложений у Kaspi нет, а
// неофициальные (разбор страниц, закрытые эндпоинты мобильного приложения) ТЗ запрещает — поэтому
// здесь нет ни одного сетевого запроса. Когда появится договор с Kaspi, реализацию подставляют в
// `kaspiProvider`, а флаг `KASPI_ENABLED` включают; до тех пор экран честно пишет «не подключено».

/** Предложение продавца по штрихкоду — то, что вернул бы официальный партнёрский API. */
export type KaspiOffer = {
  barcode: string;
  title: string;
  /** Цена в тенге, как отдаёт партнёрский API */
  price: number;
  merchant: string;
  url: string;
};

export type KaspiStatus =
  | { state: 'disabled' }
  | { state: 'not_connected'; reason: 'no_agreement' }
  | { state: 'connected' };

/** Что должна уметь реализация. Ни одной сейчас нет. */
export interface KaspiProvider {
  offers(barcode: string): Promise<KaspiOffer[]>;
}

/** Выключатель всей интеграции. Пока false: ни экранов с ценами, ни запросов. */
export const KASPI_ENABLED = false;

/** Подставляется после официального соглашения. */
const kaspiProvider: KaspiProvider | null = null;

export function kaspiStatus(enabled = KASPI_ENABLED, provider: KaspiProvider | null = kaspiProvider): KaspiStatus {
  if (!enabled) return { state: 'disabled' };
  if (!provider) return { state: 'not_connected', reason: 'no_agreement' };
  return { state: 'connected' };
}

/** Предложения по штрихкоду. Без подключения — пустой список, а не выдуманные цены. */
export async function kaspiOffers(
  barcode: string,
  enabled = KASPI_ENABLED,
  provider: KaspiProvider | null = kaspiProvider,
): Promise<KaspiOffer[]> {
  if (kaspiStatus(enabled, provider).state !== 'connected' || !provider) return [];
  return provider.offers(barcode);
}
