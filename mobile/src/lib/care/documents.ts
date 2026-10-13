// Тексты документов AINA Care: заявление в территориальный департамент санитарно-эпидемиологического
// контроля (КСЭК МЗ РК) и претензия продавцу. Собираются из того, что человек записал в обращении;
// пустое поле — линия «________», которую дописывают от руки или правят на экране.
//
// Правовые границы: документ не утверждает, что отравление было и что виноват продавец, — только
// «предполагаю» и просьба проверить. Ссылки на Закон РК от 4 мая 2010 года № 274-IV «О защите прав
// потребителей» (ст. 16 — возмещение вреда, ст. 30 и 31 — обязанности продавца, ст. 42-4 — ответ
// на претензию в течение 10 календарных дней) сверены по открытым источникам 12.10.2026;
// экран просит проверить действующую редакцию на adilet.zan.kz перед отправкой.

import type { Lang } from '@/constants';

import type { Incident, PhotoKind } from './incident';

export type DocumentKind = 'ksek' | 'claim';

const BLANK = '________';
const v = (value: string) => value.trim() || BLANK;

const ATTACHMENTS: Record<Lang, Record<PhotoKind, string>> = {
  ru: {
    package: 'Фото упаковки продукта',
    receipt: 'Фото кассового чека',
    remains: 'Фото остатков продукта',
    medical: 'Копии медицинских документов',
    other: 'Другие фото',
  },
  kk: {
    package: 'Өнім қаптамасының фотосы',
    receipt: 'Кассалық чектің фотосы',
    remains: 'Өнім қалдығының фотосы',
    medical: 'Медициналық құжаттардың көшірмелері',
    other: 'Басқа фотолар',
  },
  en: {
    package: 'Photos of the product packaging',
    receipt: 'Photo of the receipt',
    remains: 'Photos of the remaining product',
    medical: 'Copies of medical documents',
    other: 'Other photos',
  },
};

const PIECES: Record<Lang, string> = { ru: 'шт.', kk: 'дана', en: 'pcs' };
const NONE: Record<Lang, string> = { ru: 'нет', kk: 'жоқ', en: 'none' };

function attachments(incident: Incident, lang: Lang): string {
  const counts = new Map<PhotoKind, number>();
  for (const photo of incident.photos) counts.set(photo.kind, (counts.get(photo.kind) ?? 0) + 1);
  if (counts.size === 0) return NONE[lang];
  return [...counts.entries()]
    .map(([kind, n], i) => `${i + 1}. ${ATTACHMENTS[lang][kind]} (${n} ${PIECES[lang]}).`)
    .join('\n');
}

function productFacts(incident: Incident, lang: Lang): string {
  const parts = {
    ru: `изготовитель — ${v(incident.manufacturer)}; штрихкод — ${v(incident.barcode)}; номер партии — ${v(incident.batch)}; дата изготовления — ${v(incident.madeOn)}; срок годности — ${v(incident.bestBefore)}`,
    kk: `өндіруші — ${v(incident.manufacturer)}; штрихкод — ${v(incident.barcode)}; партия нөмірі — ${v(incident.batch)}; дайындалған күні — ${v(incident.madeOn)}; жарамдылық мерзімі — ${v(incident.bestBefore)}`,
    en: `manufacturer — ${v(incident.manufacturer)}; barcode — ${v(incident.barcode)}; batch number — ${v(incident.batch)}; production date — ${v(incident.madeOn)}; best before — ${v(incident.bestBefore)}`,
  };
  return parts[lang];
}

function doctorLine(incident: Incident, lang: Lang): string | null {
  if (incident.sawDoctor === true) {
    const note = incident.doctorNote.trim();
    return {
      ru: `Я обращался(-ась) за медицинской помощью${note ? `: ${note}` : ''}.`,
      kk: `Медициналық көмекке жүгіндім${note ? `: ${note}` : ''}.`,
      en: `I sought medical help${note ? `: ${note}` : ''}.`,
    }[lang];
  }
  if (incident.sawDoctor === false) {
    return { ru: 'За медицинской помощью я не обращался(-ась).', kk: 'Медициналық көмекке жүгінген жоқпын.', en: 'I did not seek medical help.' }[lang];
  }
  return null;
}

function othersLine(incident: Incident, lang: Lang): string | null {
  if (incident.othersAffected !== true) return null;
  return {
    ru: `Пострадали также: ${v(incident.othersNote)}.`,
    kk: `Сондай-ақ зардап шеккендер: ${v(incident.othersNote)}.`,
    en: `Other people affected: ${v(incident.othersNote)}.`,
  }[lang];
}

function sender(incident: Incident, lang: Lang): string {
  const labels = {
    ru: ['от', 'адрес', 'телефон'],
    kk: ['', 'мекенжайы', 'телефоны'],
    en: ['from', 'address', 'phone'],
  }[lang];
  const name = labels[0] ? `${labels[0]} ${v(incident.applicantName)}` : v(incident.applicantName);
  return `${name}\n${labels[1]}: ${v(incident.applicantAddress)}\n${labels[2]}: ${v(incident.applicantPhone)}`;
}

function formatToday(today: Date): string {
  const dd = String(today.getDate()).padStart(2, '0');
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  return `${dd}.${mm}.${today.getFullYear()}`;
}

/** Строки документа; null — строки нет (не обращался к врачу и т. п.), '' — пустая строка между абзацами. */
const lines = (...parts: (string | null)[]) => parts.filter((part): part is string => part !== null).join('\n');

function ksek(incident: Incident, lang: Lang, today: string): string {
  const files = attachments(incident, lang);
  switch (lang) {
    case 'ru':
      return lines(
        `В Департамент санитарно-эпидемиологического контроля ${v(incident.region)}`,
        'Комитета санитарно-эпидемиологического контроля',
        'Министерства здравоохранения Республики Казахстан',
        '',
        sender(incident, lang),
        '',
        'ЗАЯВЛЕНИЕ',
        'о предполагаемом пищевом отравлении',
        '',
        `${v(incident.consumedAt)} я употребил(а) пищевой продукт «${v(incident.productName)}».`,
        `Сведения о продукте: ${productFacts(incident, lang)}.`,
        `Продукт приобретён ${v(incident.purchasedOn)} в магазине «${v(incident.storeName)}» по адресу: ${v(incident.storeAddress)}.`,
        '',
        `${v(incident.symptomsAt)} у меня появились симптомы: ${v(incident.symptoms)}.`,
        doctorLine(incident, lang),
        othersLine(incident, lang),
        '',
        'Предполагаю, что ухудшение самочувствия связано с этим продуктом. Прошу провести проверку указанной продукции и объекта, где она реализуется, при необходимости — отбор проб и лабораторные исследования, принять меры в соответствии с законодательством Республики Казахстан и сообщить мне о результатах рассмотрения.',
        '',
        'Приложения:',
        files,
        '',
        `Дата: ${today}`,
        `Подпись: ${BLANK}`,
      );
    case 'kk':
      return lines(
        'Қазақстан Республикасы Денсаулық сақтау министрлігі',
        'Санитариялық-эпидемиологиялық бақылау комитетінің',
        `${v(incident.region)} санитариялық-эпидемиологиялық бақылау департаментіне`,
        '',
        sender(incident, lang),
        '',
        'ӨТІНІШ',
        'болжамды тағамнан улану туралы',
        '',
        `${v(incident.consumedAt)} мен «${v(incident.productName)}» тағам өнімін тұтындым.`,
        `Өнім туралы мәліметтер: ${productFacts(incident, lang)}.`,
        `Өнім ${v(incident.purchasedOn)} «${v(incident.storeName)}» дүкенінен сатып алынды, мекенжайы: ${v(incident.storeAddress)}.`,
        '',
        `${v(incident.symptomsAt)} менде мынадай белгілер пайда болды: ${v(incident.symptoms)}.`,
        doctorLine(incident, lang),
        othersLine(incident, lang),
        '',
        'Жағдайымның нашарлауы осы өніммен байланысты деп болжаймын. Көрсетілген өнімге және ол сатылатын объектіге тексеру жүргізуді, қажет болған жағдайда сынама алып, зертханалық зерттеу жүргізуді, Қазақстан Республикасының заңнамасына сәйкес шара қолдануды және қарау нәтижесі туралы маған хабарлауды сұраймын.',
        '',
        'Қосымшалар:',
        files,
        '',
        `Күні: ${today}`,
        `Қолы: ${BLANK}`,
      );
    case 'en':
      return lines(
        `To: Department of Sanitary and Epidemiological Control, ${v(incident.region)}`,
        'Committee of Sanitary and Epidemiological Control',
        'Ministry of Health of the Republic of Kazakhstan',
        '',
        sender(incident, lang),
        '',
        'APPLICATION',
        'regarding suspected food poisoning',
        '',
        `On ${v(incident.consumedAt)} I consumed the food product “${v(incident.productName)}”.`,
        `Product details: ${productFacts(incident, lang)}.`,
        `The product was bought on ${v(incident.purchasedOn)} at “${v(incident.storeName)}”, ${v(incident.storeAddress)}.`,
        '',
        `On ${v(incident.symptomsAt)} I developed the following symptoms: ${v(incident.symptoms)}.`,
        doctorLine(incident, lang),
        othersLine(incident, lang),
        '',
        'I believe my condition may be related to this product. I ask you to inspect the product and the place where it is sold, to take samples for laboratory testing if necessary, to take measures in accordance with the legislation of the Republic of Kazakhstan, and to inform me of the outcome.',
        '',
        'Attachments:',
        files,
        '',
        `Date: ${today}`,
        `Signature: ${BLANK}`,
      );
  }
}

function claim(incident: Incident, lang: Lang, today: string): string {
  const files = attachments(incident, lang);
  const price = v(incident.price);
  switch (lang) {
    case 'ru':
      return lines(
        `Кому: ${v(incident.storeName)}`,
        `адрес: ${v(incident.storeAddress)}`,
        '',
        sender(incident, lang),
        '',
        'ПРЕТЕНЗИЯ',
        '',
        `${v(incident.purchasedOn)} в вашем магазине я приобрел(а) товар «${v(incident.productName)}» (${productFacts(incident, lang)}) по цене ${price} тенге, что подтверждается кассовым чеком.`,
        '',
        `${v(incident.consumedAt)} после употребления этого товара у меня появились симптомы: ${v(incident.symptoms)}.`,
        doctorLine(incident, lang),
        '',
        'Предполагаю, что мне был продан товар ненадлежащего качества. Руководствуясь Законом Республики Казахстан от 4 мая 2010 года № 274-IV «О защите прав потребителей» (статьи 16, 30 и 31), прошу:',
        `1. Вернуть уплаченную за товар сумму — ${price} тенге.`,
        `2. Возместить расходы на лечение и лекарства при их документальном подтверждении — ${BLANK} тенге.`,
        '',
        'В соответствии со статьёй 42-4 указанного Закона прошу рассмотреть претензию и дать письменный ответ в течение десяти календарных дней со дня её получения. При отказе или отсутствии ответа оставляю за собой право обратиться в уполномоченный орган в сфере защиты прав потребителей и в суд.',
        '',
        'Приложения:',
        files,
        '',
        `Дата: ${today}`,
        `Подпись: ${BLANK}`,
      );
    case 'kk':
      return lines(
        `Кімге: ${v(incident.storeName)}`,
        `мекенжайы: ${v(incident.storeAddress)}`,
        '',
        `Кімнен: ${sender(incident, lang)}`,
        '',
        'КІНӘРАТ-ТАЛАП',
        '',
        `${v(incident.purchasedOn)} сіздің дүкеніңізден «${v(incident.productName)}» тауарын сатып алдым (${productFacts(incident, lang)}), бағасы ${price} теңге, бұл кассалық чекпен расталады.`,
        '',
        `${v(incident.consumedAt)} осы тауарды тұтынғаннан кейін менде мынадай белгілер пайда болды: ${v(incident.symptoms)}.`,
        doctorLine(incident, lang),
        '',
        'Маған сапасы тиісті емес тауар сатылды деп болжаймын. «Тұтынушылардың құқықтарын қорғау туралы» 2010 жылғы 4 мамырдағы № 274-IV Қазақстан Республикасының Заңын (16, 30 және 31-баптар) басшылыққа ала отырып, мынаны сұраймын:',
        `1. Тауар үшін төленген соманы қайтаруды — ${price} теңге.`,
        `2. Емделу мен дәрі-дәрмекке жұмсалған шығындарды құжатпен расталған жағдайда өтеуді — ${BLANK} теңге.`,
        '',
        'Аталған Заңның 42-4-бабына сәйкес кінәрат-талапты қарап, оны алған күннен бастап он күнтізбелік күн ішінде жазбаша жауап беруіңізді сұраймын. Бас тартылған немесе жауап болмаған жағдайда тұтынушылардың құқықтарын қорғау саласындағы уәкілетті органға және сотқа жүгіну құқығымды өзімде қалдырамын.',
        '',
        'Қосымшалар:',
        files,
        '',
        `Күні: ${today}`,
        `Қолы: ${BLANK}`,
      );
    case 'en':
      return lines(
        `To: ${v(incident.storeName)}`,
        `address: ${v(incident.storeAddress)}`,
        '',
        sender(incident, lang),
        '',
        'CLAIM',
        '',
        `On ${v(incident.purchasedOn)} I bought “${v(incident.productName)}” in your store (${productFacts(incident, lang)}) for ${price} tenge, as confirmed by the receipt.`,
        '',
        `On ${v(incident.consumedAt)}, after eating this product, I developed the following symptoms: ${v(incident.symptoms)}.`,
        doctorLine(incident, lang),
        '',
        'I believe I was sold a product of inadequate quality. Under the Law of the Republic of Kazakhstan No. 274-IV of 4 May 2010 “On Consumer Protection” (Articles 16, 30 and 31), I request:',
        `1. A refund of the price paid — ${price} tenge.`,
        `2. Compensation of documented medical and medication expenses — ${BLANK} tenge.`,
        '',
        'Under Article 42-4 of the said Law, please review this claim and reply in writing within ten calendar days of receiving it. If refused or not answered, I reserve the right to apply to the authorised consumer protection body and to court.',
        '',
        'Attachments:',
        files,
        '',
        `Date: ${today}`,
        `Signature: ${BLANK}`,
      );
  }
}

/** Текст документа из полей обращения. Правленый человеком текст хранится отдельно (incident.ksekText / claimText). */
export function buildDocument(kind: DocumentKind, incident: Incident, lang: Lang, today: Date): string {
  const date = formatToday(today);
  return kind === 'ksek' ? ksek(incident, lang, date) : claim(incident, lang, date);
}

/** Текст, который показывает экран: правленый, если человек его менял, иначе собранный заново. */
export function documentText(kind: DocumentKind, incident: Incident, lang: Lang, today: Date): string {
  const edited = kind === 'ksek' ? incident.ksekText : incident.claimText;
  return edited ?? buildDocument(kind, incident, lang, today);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** HTML для печати в PDF: лист A4, шрифт с засечками, переносы строк как в тексте. */
export function documentHtml(title: string, text: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
@page { size: A4; margin: 22mm 20mm; }
body { font-family: 'Times New Roman', Georgia, serif; font-size: 13pt; line-height: 1.45; color: #111; }
.doc { white-space: pre-wrap; word-wrap: break-word; }
</style></head><body><div class="doc">${escapeHtml(text)}</div></body></html>`;
}
