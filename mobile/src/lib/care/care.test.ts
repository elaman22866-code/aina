import { buildDocument, documentHtml, documentText } from './documents';
import { evidenceChecklist, evidenceProgress, newIncident, parseIncidents, upsertIncident } from './incident';

const day = new Date(2026, 9, 12);

function sample() {
  const incident = newIncident('i1', day, { productName: 'Сметана 20%', barcode: '4870102123456' });
  return {
    ...incident,
    manufacturer: 'АО «Компания»',
    storeName: 'Магнум',
    storeAddress: 'Алматы, пр. Абая, 1',
    purchasedOn: '10.10.2026',
    consumedAt: '10.10.2026 19:00',
    symptomsAt: '11.10.2026 02:00',
    symptoms: 'тошнота, рвота',
    price: '890',
    applicantName: 'Иванова А.',
    region: 'города Алматы',
    sawDoctor: true,
    doctorNote: 'поликлиника № 5',
    photos: [{ id: 'p1', kind: 'receipt' as const, uri: 'file://r.jpg', addedAt: day.toISOString() }],
  };
}

describe('обращение', () => {
  it('новое обращение берёт подсказки из карточки товара', () => {
    const incident = newIncident('x', day, { productName: '  Кефир ', barcode: '123' });
    expect(incident).toMatchObject({ productName: 'Кефир', barcode: '123', sawDoctor: null, photos: [] });
  });

  it('сохранённый список переживает порчу и чужие поля', () => {
    expect(parseIncidents('{не json')).toEqual([]);
    const raw = JSON.stringify([sample(), { id: 5 }, { id: 'y', photos: [{ id: 'p', kind: 'selfie', uri: 'x' }] }]);
    const parsed = parseIncidents(raw);
    expect(parsed.map((i) => i.id)).toEqual(['i1', 'y']);
    expect(parsed[0].photos).toHaveLength(1);
    expect(parsed[1].photos).toEqual([]);
  });

  it('изменённое обращение поднимается наверх без дублей', () => {
    const a = newIncident('a', day);
    const b = newIncident('b', day);
    expect(upsertIncident([a, b], { ...b, productName: 'Х' }).map((i) => i.id)).toEqual(['b', 'a']);
  });

  it('чек-лист доказательств: врач добавляет пункт о медицинских документах', () => {
    const incident = sample();
    const keys = evidenceChecklist(incident).map((item) => `${item.key}:${item.done}`);
    expect(keys).toEqual(['package:false', 'receipt:true', 'remains:false', 'purchase:true', 'symptoms:true', 'medical:false']);
    expect(evidenceProgress(incident)).toEqual({ done: 3, total: 5 });
    expect(evidenceChecklist({ ...incident, sawDoctor: false }).some((item) => item.key === 'medical')).toBe(false);
  });
});

describe('документы', () => {
  it('заявление в КСЭК подставляет продукт, магазин, симптомы и приложения', () => {
    const text = buildDocument('ksek', sample(), 'ru', day);
    expect(text).toContain('Департамент санитарно-эпидемиологического контроля города Алматы');
    expect(text).toContain('«Сметана 20%»');
    expect(text).toContain('штрихкод — 4870102123456');
    expect(text).toContain('Я обращался(-ась) за медицинской помощью: поликлиника № 5.');
    expect(text).toContain('1. Фото кассового чека (1 шт.).');
    expect(text).toContain('Дата: 12.10.2026');
    // Не утверждаем отравление — только предполагаем.
    expect(text).toContain('Предполагаю');
  });

  it('пустые поля — линия для записи от руки', () => {
    const text = buildDocument('ksek', newIncident('e', day), 'ru', day);
    expect(text).toContain('номер партии — ________');
    expect(text).toContain('Приложения:\nнет');
    // Абзацы разделены пустой строкой, отсутствующая строка про врача не оставляет дыры.
    expect(text).toContain('Казахстан\n\nот ________');
    expect(text).not.toContain('\n\n\n');
  });

  it('претензия ссылается на закон и срок ответа, сумма из обращения', () => {
    const text = buildDocument('claim', sample(), 'ru', day);
    expect(text).toContain('№ 274-IV');
    expect(text).toContain('статьёй 42-4');
    expect(text).toContain('Вернуть уплаченную за товар сумму — 890 тенге.');
  });

  it('документы есть на казахском и английском', () => {
    expect(buildDocument('ksek', sample(), 'kk', day)).toContain('ӨТІНІШ');
    expect(buildDocument('claim', sample(), 'kk', day)).toContain('КІНӘРАТ-ТАЛАП');
    expect(buildDocument('claim', sample(), 'en', day)).toContain('CLAIM');
  });

  it('правленый текст важнее собранного', () => {
    expect(documentText('claim', { ...sample(), claimText: 'мой текст' }, 'ru', day)).toBe('мой текст');
  });

  it('HTML для PDF экранирует текст', () => {
    expect(documentHtml('Т', 'a < b & "c"')).toContain('a &lt; b &amp; &quot;c&quot;');
  });
});
