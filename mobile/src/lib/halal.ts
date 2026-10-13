// AINA HALAL: что можно честно сказать о халал-статусе товара. Источник свидетельств — реестр
// предприятий Halal Damu (ДУМК, halaldamu.kz): в нём предприятие и торговая марка, срок свидетельства,
// но нет списка товаров. Поэтому «Сертифицировано» про конкретный товар мы не говорим никогда:
// — свидетельство у марки из реестра → «у производителя есть свидетельство», с номером и сроком;
// — отметка «халал» с упаковки или из магазина без свидетельства → только «отмечен как халал»;
// — ничего нет → «нет сведений», и это не значит, что продукт не халал.
// Строка свидетельства в каталоге (kz-food-db/sources/halal.py): «Халал Даму № 000165 до 2027-05-24 («DAS»)».

import type { Lang } from '@/constants';

export type HalalCertificate = { number: string; validTo: string; holder: string };

export type HalalStatus =
  | { kind: 'brand'; cert: HalalCertificate; expired: boolean; labeled: boolean }
  | { kind: 'label' }
  | { kind: 'unknown' };

const CERT = /Халал\s+Даму\s*№\s*([\w/-]+)\s+до\s+(\d{4}-\d{2}-\d{2})\s*\(\s*[«"']?(.+?)[»"']?\s*\)\s*$/i;

export function parseHalalCert(text: string | null | undefined): HalalCertificate | null {
  const match = text ? CERT.exec(text.trim()) : null;
  return match ? { number: match[1], validTo: match[2], holder: match[3].trim() } : null;
}

const isoDay = (date: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export function halalStatus(
  facts: { isHalal: boolean; halalCert: string | null } | null | undefined,
  today: Date,
): HalalStatus {
  const cert = parseHalalCert(facts?.halalCert);
  if (cert) return { kind: 'brand', cert, expired: cert.validTo < isoDay(today), labeled: !!facts?.isHalal };
  if (facts?.isHalal) return { kind: 'label' };
  return { kind: 'unknown' };
}

/** Номер свидетельства для сравнения: без пробелов и ведущих нулей («000165» = «165»). */
export function certKey(number: string): string {
  return number.replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toLowerCase();
}

/** Ищет свидетельство по номеру среди строк каталога. Номер может встретиться у нескольких марок. */
export function findCertificates(certTexts: string[], number: string): HalalCertificate[] {
  const key = certKey(number);
  if (!key) return [];
  const seen = new Set<string>();
  const out: HalalCertificate[] = [];
  for (const text of certTexts) {
    const cert = parseHalalCert(text);
    if (!cert || certKey(cert.number) !== key) continue;
    const id = `${cert.number}|${cert.holder}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(cert);
  }
  return out;
}

/** «2027-05-24» → «24.05.2027». */
export function formatCertDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}.${m}.${y}` : iso;
}

export const HALAL_REGISTRY_URL: Record<Lang, string> = {
  ru: 'https://halaldamu.kz/reestr/',
  kk: 'https://halaldamu.kz/kz/reestr/',
  en: 'https://halaldamu.kz/reestr/',
};
