import { certKey, findCertificates, formatCertDate, halalStatus, parseHalalCert } from './halal';

const day = new Date(2026, 9, 13);

describe('халал', () => {
  it('разбирает строку свидетельства из каталога, в том числе с прямыми кавычками', () => {
    expect(parseHalalCert('Халал Даму № 000165 до 2027-05-24 («DAS»)')).toEqual({ number: '000165', validTo: '2027-05-24', holder: 'DAS' });
    expect(parseHalalCert('Халал Даму № 001593/1 до 2027-07-14 ("Ragout")')).toEqual({ number: '001593/1', validTo: '2027-07-14', holder: 'Ragout' });
    expect(parseHalalCert('халал')).toBeNull();
    expect(parseHalalCert(null)).toBeNull();
  });

  it('свидетельство марки — не «сертифицирован товар», и срок проверяется', () => {
    const status = halalStatus({ isHalal: false, halalCert: 'Халал Даму № 000028 до 2026-10-05 («JACOBS»)' }, day);
    expect(status).toMatchObject({ kind: 'brand', expired: true, labeled: false });
    expect(halalStatus({ isHalal: true, halalCert: 'Халал Даму № 000165 до 2027-05-24 («DAS»)' }, day)).toMatchObject({
      kind: 'brand',
      expired: false,
      labeled: true,
    });
  });

  it('отметка с упаковки без свидетельства и отсутствие сведений различаются', () => {
    expect(halalStatus({ isHalal: true, halalCert: null }, day)).toEqual({ kind: 'label' });
    expect(halalStatus({ isHalal: false, halalCert: null }, day)).toEqual({ kind: 'unknown' });
    expect(halalStatus(null, day)).toEqual({ kind: 'unknown' });
  });

  it('номер находится без ведущих нулей и без повторов', () => {
    const certs = [
      'Халал Даму № 000460 до 2027-03-26 («Boszhan»)',
      'Халал Даму № 000460 до 2027-03-26 («ПЕРВОМАЙСКИЕ ДЕЛИКАТЕСЫ»)',
      'Халал Даму № 000460 до 2027-03-26 («Boszhan»)',
      'Халал Даму № 000165 до 2027-05-24 («DAS»)',
    ];
    expect(certKey('000460')).toBe('460');
    expect(findCertificates(certs, '460').map((c) => c.holder)).toEqual(['Boszhan', 'ПЕРВОМАЙСКИЕ ДЕЛИКАТЕСЫ']);
    expect(findCertificates(certs, '999')).toEqual([]);
    expect(formatCertDate('2027-05-24')).toBe('24.05.2027');
  });
});
