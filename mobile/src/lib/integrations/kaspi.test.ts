import { kaspiOffers, kaspiStatus, type KaspiProvider } from './kaspi';

describe('Kaspi', () => {
  const provider: KaspiProvider = {
    offers: async (barcode) => [{ barcode, title: 'Молоко', price: 650, merchant: 'Магазин', url: 'https://kaspi.kz/' }],
  };

  it('по умолчанию выключено и ничего не запрашивает', async () => {
    expect(kaspiStatus()).toEqual({ state: 'disabled' });
    expect(await kaspiOffers('4870000000000')).toEqual([]);
  });

  it('включено без договора — «не подключено», цен нет', async () => {
    expect(kaspiStatus(true, null)).toEqual({ state: 'not_connected', reason: 'no_agreement' });
    expect(await kaspiOffers('4870000000000', true, null)).toEqual([]);
  });

  it('с официальной реализацией — отдаёт её предложения', async () => {
    expect(kaspiStatus(true, provider)).toEqual({ state: 'connected' });
    expect(await kaspiOffers('1', true, provider)).toHaveLength(1);
  });
});
