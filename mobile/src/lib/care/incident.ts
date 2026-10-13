// Обращение AINA Care — всё, что человек записал о предполагаемом отравлении: продукт, магазин, время,
// симптомы, фото доказательств и тексты документов. Чистые функции без хранилища: тесты и экраны
// работают с одними и теми же правилами. Хранится только на телефоне (store.ts) и никуда не уходит
// без действия человека — медицинские документы третьим лицам не передаём.

export type PhotoKind = 'package' | 'receipt' | 'remains' | 'medical' | 'other';
export const PHOTO_KINDS: PhotoKind[] = ['package', 'receipt', 'remains', 'medical', 'other'];

export type EvidencePhoto = { id: string; kind: PhotoKind; uri: string; addedAt: string };

export type Incident = {
  id: string;
  createdAt: string;
  updatedAt: string;
  productName: string;
  manufacturer: string;
  barcode: string;
  batch: string;
  madeOn: string;
  bestBefore: string;
  /** Сколько заплатили — для требования вернуть деньги в претензии */
  price: string;
  storeName: string;
  storeAddress: string;
  purchasedOn: string;
  consumedAt: string;
  symptomsAt: string;
  symptoms: string;
  /** null — человек ещё не ответил */
  sawDoctor: boolean | null;
  doctorNote: string;
  othersAffected: boolean | null;
  othersNote: string;
  /** Заявитель — подставляется в заявление и претензию */
  applicantName: string;
  applicantAddress: string;
  applicantPhone: string;
  /** Город или область — к какому департаменту санитарно-эпидемиологического контроля обращаться */
  region: string;
  photos: EvidencePhoto[];
  /** Тексты документов после правки человеком; null — ещё не правили, собираются заново из полей */
  ksekText: string | null;
  claimText: string | null;
};

export type TextField = {
  [K in keyof Incident]: Incident[K] extends string ? K : never;
}[keyof Incident];

const TEXT_FIELDS: TextField[] = [
  'productName', 'manufacturer', 'barcode', 'batch', 'madeOn', 'bestBefore', 'price',
  'storeName', 'storeAddress', 'purchasedOn', 'consumedAt', 'symptomsAt', 'symptoms',
  'doctorNote', 'othersNote', 'applicantName', 'applicantAddress', 'applicantPhone', 'region',
];

/** Не больше обращений на телефоне: список не разрастается бесконечно, а старые человек удаляет сам. */
export const MAX_INCIDENTS = 30;

export function newIncident(id: string, now: Date, prefill: Partial<Pick<Incident, TextField>> = {}): Incident {
  const base: Incident = {
    id,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    productName: '', manufacturer: '', barcode: '', batch: '', madeOn: '', bestBefore: '', price: '',
    storeName: '', storeAddress: '', purchasedOn: '', consumedAt: '', symptomsAt: '', symptoms: '',
    sawDoctor: null, doctorNote: '', othersAffected: null, othersNote: '',
    applicantName: '', applicantAddress: '', applicantPhone: '', region: '',
    photos: [],
    ksekText: null,
    claimText: null,
  };
  for (const field of TEXT_FIELDS) {
    const value = prefill[field];
    if (typeof value === 'string') base[field] = value.trim();
  }
  return base;
}

const str = (value: unknown) => (typeof value === 'string' ? value : '');
const yesNo = (value: unknown) => (typeof value === 'boolean' ? value : null);

/** Разбор сохранённого списка: испорченный JSON и чужие поля не роняют экран. */
export function parseIncidents(raw: string | null): Incident[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: Incident[] = [];
  for (const item of data) {
    if (!item || typeof item !== 'object' || typeof (item as Incident).id !== 'string') continue;
    const src = item as Record<string, unknown>;
    const incident = newIncident(str(src.id), new Date(0));
    incident.createdAt = str(src.createdAt) || incident.createdAt;
    incident.updatedAt = str(src.updatedAt) || incident.createdAt;
    for (const field of TEXT_FIELDS) incident[field] = str(src[field]);
    incident.sawDoctor = yesNo(src.sawDoctor);
    incident.othersAffected = yesNo(src.othersAffected);
    incident.ksekText = typeof src.ksekText === 'string' ? src.ksekText : null;
    incident.claimText = typeof src.claimText === 'string' ? src.claimText : null;
    incident.photos = Array.isArray(src.photos)
      ? src.photos.filter(
          (p): p is EvidencePhoto =>
            !!p && typeof p.id === 'string' && typeof p.uri === 'string' && PHOTO_KINDS.includes(p.kind),
        )
      : [];
    out.push(incident);
  }
  return out.slice(0, MAX_INCIDENTS);
}

/** Новое или изменённое обращение — наверх списка. */
export function upsertIncident(list: Incident[], incident: Incident): Incident[] {
  return [incident, ...list.filter((item) => item.id !== incident.id)].slice(0, MAX_INCIDENTS);
}

export type EvidenceKey = 'package' | 'receipt' | 'remains' | 'purchase' | 'symptoms' | 'medical';

export type EvidenceItem = { key: EvidenceKey; done: boolean; optional: boolean };

/**
 * Чек-лист доказательств, как в макете «Сохраните доказательства»: чем больше отмечено, тем легче
 * проверяющим. Остатки продукта есть не всегда — пункт необязательный. Медицинские документы
 * нужны, только если человек обращался к врачу.
 */
export function evidenceChecklist(incident: Incident): EvidenceItem[] {
  const has = (kind: PhotoKind) => incident.photos.some((photo) => photo.kind === kind);
  const items: EvidenceItem[] = [
    { key: 'package', done: has('package'), optional: false },
    { key: 'receipt', done: has('receipt'), optional: false },
    { key: 'remains', done: has('remains'), optional: true },
    { key: 'purchase', done: !!incident.purchasedOn.trim() && !!incident.storeName.trim(), optional: false },
    { key: 'symptoms', done: !!incident.symptoms.trim(), optional: false },
  ];
  if (incident.sawDoctor) items.push({ key: 'medical', done: has('medical'), optional: false });
  return items;
}

/** Доля собранного обязательного — для полоски прогресса. */
export function evidenceProgress(incident: Incident): { done: number; total: number } {
  const required = evidenceChecklist(incident).filter((item) => !item.optional);
  return { done: required.filter((item) => item.done).length, total: required.length };
}

/** Короткое название обращения для списка. */
export function incidentTitle(incident: Incident, fallback: string): string {
  return incident.productName.trim() || incident.barcode.trim() || fallback;
}
