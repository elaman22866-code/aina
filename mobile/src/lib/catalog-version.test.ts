import { catalogBaseUrl, catalogDate, isNewerCatalog } from './catalog-version';

describe('isNewerCatalog', () => {
  it('сравнивает дату сборки: вшитый старый каталог не затирает скачанный новый', () => {
    expect(isNewerCatalog('2026-10-20-15100', '2026-10-12-14978')).toBe(true);
    expect(isNewerCatalog('2026-10-12-14978', '2026-10-20-15100')).toBe(false);
  });
  it('та же версия — не новее, пересборка в тот же день — новее', () => {
    expect(isNewerCatalog('2026-10-12-14978', '2026-10-12-14978')).toBe(false);
    expect(isNewerCatalog('2026-10-12-15002', '2026-10-12-14978')).toBe(true);
  });
  it('нет установленного или версия непонятна — берём новый', () => {
    expect(isNewerCatalog('2026-10-12-14978', null)).toBe(true);
    expect(isNewerCatalog('abc', '2026-10-12-14978')).toBe(true);
  });
});

describe('catalogBaseUrl', () => {
  it('свой адрес важнее Supabase и всегда кончается косой чертой', () => {
    expect(catalogBaseUrl('https://cdn.example.kz/catalog', 'https://x.supabase.co')).toBe('https://cdn.example.kz/catalog/');
  });
  it('по умолчанию — публичная папка catalog в Supabase Storage', () => {
    expect(catalogBaseUrl(null, 'https://abc.supabase.co/')).toBe('https://abc.supabase.co/storage/v1/object/public/catalog/');
  });
  it('без адресов обновления нет', () => {
    expect(catalogBaseUrl('  ', null)).toBeNull();
  });
});

describe('catalogDate', () => {
  it('берёт из версии только дату, без числа товаров', () => {
    expect(catalogDate('2026-10-12-14994')).toBe('12.10.2026');
    expect(catalogDate('dev')).toBe('dev');
  });
});
