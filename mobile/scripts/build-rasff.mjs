// Уведомления RASFF о Казахстане → assets/rasff.json (npm run rasff, из mobile/).
//
// RASFF — система быстрого оповещения ЕС о пищевых продуктах и кормах. Публичный поиск RASFF Window
// отдаёт уведомления без ключей: два списка — продукты, происходящие из Казахстана, и продукты, которые
// попали в Казахстан (страна распространения). По каждому берутся подробности: что нашли, результат
// анализа и допустимая норма, принятые меры. Имена и контакты сотрудников из подробностей не сохраняются.
//
// Подписи на ru/kk/en лежат в самом JSON, как в registry.json. Новый продукт или вещество без перевода
// показывается по-английски — скрипт перечисляет их в конце, чтобы дописать словари ниже.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = 'https://webgate.ec.europa.eu/rasff-window/backend/public';
const WINDOW = 'https://webgate.ec.europa.eu/rasff-window/screen/notification/';
const KAZAKHSTAN = 5127; // id страны в справочнике RASFF (backend/public/country/list/)
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'rasff.json');

// ---------- словари ----------

const HAZARDS = {
  hcn: { ru: 'Синильная кислота', kk: 'Синиль қышқылы', en: 'Hydrocyanic acid' },
  erucic: { ru: 'Эруковая кислота', kk: 'Эрук қышқылы', en: 'Erucic acid' },
  pesticides: { ru: 'Остатки пестицидов', kk: 'Пестицид қалдықтары', en: 'Pesticide residues' },
  ethylene_oxide: { ru: 'Оксид этилена', kk: 'Этилен оксиді', en: 'Ethylene oxide' },
  salmonella: { ru: 'Сальмонелла', kk: 'Сальмонелла', en: 'Salmonella' },
  norovirus: { ru: 'Норовирус', kk: 'Норовирус', en: 'Norovirus' },
  mycotoxins: { ru: 'Микотоксины', kk: 'Микотоксиндер', en: 'Mycotoxins' },
  natural_toxins: { ru: 'Природные токсины', kk: 'Табиғи токсиндер', en: 'Natural toxins' },
  metals: { ru: 'Тяжёлые металлы', kk: 'Ауыр металдар', en: 'Heavy metals' },
  migration: { ru: 'Вещества из посуды и упаковки', kk: 'Ыдыс пен қаптамадан өтетін заттар', en: 'Migration from food contact materials' },
  gmo: { ru: 'Незарегистрированные ГМО', kk: 'Тіркелмеген ГМО', en: 'Unauthorised GMO' },
  unauthorised: { ru: 'Неразрешённые ингредиенты', kk: 'Рұқсат етілмеген құрамдастар', en: 'Unauthorised ingredients' },
  trans_fat: { ru: 'Трансжиры', kk: 'Транс майлар', en: 'Trans fats' },
  foreign: { ru: 'Посторонние предметы', kk: 'Бөгде заттар', en: 'Foreign bodies' },
  pests: { ru: 'Грызуны и вредители', kk: 'Кеміргіштер мен зиянкестер', en: 'Rodents and pests' },
  irradiation: { ru: 'Незаявленное облучение', kk: 'Мәлімделмеген сәулелендіру', en: 'Undeclared irradiation' },
  labelling: { ru: 'Маркировка и прослеживаемость', kk: 'Таңбалау және қадағалау', en: 'Labelling and traceability' },
  storage: { ru: 'Нарушение хранения', kk: 'Сақтау шарттарының бұзылуы', en: 'Storage conditions' },
  spoilage: { ru: 'Порча продукта', kk: 'Өнімнің бұзылуы', en: 'Spoilage' },
  other: { ru: 'Другое', kk: 'Басқа', en: 'Other' },
};

/** Опасность по названию находки RASFF. Порядок важен: оксид этилена RASFF записывает в «остатки пестицидов». */
const HAZARD_RULES = [
  [/cyanide|hydrocyanic/i, 'hcn'],
  [/erucic/i, 'erucic'],
  [/ethylene oxide|chloroethanol/i, 'ethylene_oxide'],
  [/salmonella/i, 'salmonella'],
  [/norovirus/i, 'norovirus'],
  [/mycotoxin|ochratoxin|aflatoxin|T-2 toxin/i, 'mycotoxins'],
  [/natural toxins|cereulide|tropane/i, 'natural_toxins'],
  [/migration|aromatic amines/i, 'migration'],
  [/lead|cadmium|mercury|arsenic|metals/i, 'metals'],
  [/genetically modified/i, 'gmo'],
  [/novel food|unauthorised|unauthorized/i, 'unauthorised'],
  [/pesticide/i, 'pesticides'],
  [/trans fatty/i, 'trans_fat'],
  [/foreign bod/i, 'foreign'],
  [/irradiation/i, 'irradiation'],
  [/deterioration|organoleptic/i, 'spoilage'],
];

/** Уведомления без находок в подробностях — опасность по заголовку, разобрана вручную. */
const HAZARD_BY_REF = {
  '2020.1017': 'storage',
  '2020.2414': 'pests',
  '2021.0952': 'foreign',
  '2021.3976': 'ethylene_oxide',
  '2022.1822': 'ethylene_oxide',
  '2022.1799': 'salmonella',
  '2022.2452': 'salmonella',
  '2022.3786': 'migration',
  '2023.0261': 'foreign',
  '2023.1166': 'unauthorised',
  '2023.6107': 'unauthorised',
  '2023.8139': 'pests',
  '2024.0290': 'foreign',
  '2024.2289': 'labelling',
  '2024.6052': 'foreign',
  '2025.1712': 'norovirus',
  '2025.6260': 'unauthorised',
  '2025.8597': 'unauthorised',
  '2025.10008': 'spoilage',
  '2026.0179': 'natural_toxins',
  '2026.6356': 'unauthorised',
  '2026.6620': 'labelling',
};

/** Продукт по номеру уведомления: в RASFF он записан свободным текстом и на разных языках. */
const PRODUCTS = {
  '2026.8200': ['Семена горчицы', 'Қыша тұқымы', 'Mustard seeds'],
  '2026.6620': ['Гречневая крупа', 'Қарақұмық жармасы', 'Buckwheat groats'],
  '2026.5407': ['Коричневые семена льна', 'Қоңыр зығыр тұқымы', 'Brown flax seeds'],
  '2026.5011': ['Органические семена льна', 'Органикалық зығыр тұқымы', 'Organic flax seeds'],
  '2026.4468': ['Семена льна', 'Зығыр тұқымы', 'Linseed'],
  '2026.3775': ['Кондитерские изделия', 'Кондитерлік өнімдер', 'Confectionery products'],
  '2026.3520': ['Коричневые семена льна', 'Қоңыр зығыр тұқымы', 'Brown linseed'],
  '2026.3317': ['Белковые лепёшки с льном', 'Зығыр қосылған ақуызды жұқа нан', 'Protein wraps with flax'],
  '2025.9608': ['Твёрдая пшеница', 'Қатты бидай', 'Durum wheat'],
  '2025.9370': ['Семена льна', 'Зығыр тұқымы', 'Flaxseed'],
  '2025.8597': ['Водка', 'Арақ', 'Vodka'],
  '2025.7455': ['Коричневые семена льна', 'Қоңыр зығыр тұқымы', 'Brown linseed'],
  '2025.7121': ['Золотистые семена льна', 'Алтын түсті зығыр тұқымы', 'Golden flax seeds'],
  '2025.6260': ['Виски QAZANQ Standart Classic', 'QAZANQ Standart Classic вискиі', 'QAZANQ Standart Classic whiskey'],
  '2025.4518': ['Семена горчицы', 'Қыша тұқымы', 'Mustard seeds'],
  '2025.4440': ['Молотые семена льна', 'Ұнтақталған зығыр тұқымы', 'Milled flaxseed'],
  '2025.4428': ['Органические золотистые семена льна', 'Органикалық алтын түсті зығыр тұқымы', 'Organic golden linseed'],
  '2025.2634': ['Молотые семена льна', 'Ұнтақталған зығыр тұқымы', 'Ground flax seed'],
  '2025.2631': ['Подсолнечные гранулы (корм)', 'Күнбағыс түйіршіктері (жем)', 'Sunflower pellets for feed'],
  '2024.9540': ['Органические семена льна', 'Органикалық зығыр тұқымы', 'Organic flaxseed'],
  '2024.9034': ['Масличные семена', 'Майлы дақыл тұқымы', 'Oilseeds'],
  '2024.9033': ['Семена горчицы', 'Қыша тұқымы', 'Mustard seeds'],
  '2024.8035': ['Масличные семена', 'Майлы дақыл тұқымы', 'Oilseeds'],
  '2024.3322': ['Органический соевый жмых (корм)', 'Органикалық соя күнжарасы (жем)', 'Organic soy expeller (feed)'],
  '2024.3101': ['Семена льна', 'Зығыр тұқымы', 'Flaxseed'],
  '2024.2851': ['Семена льна', 'Зығыр тұқымы', 'Flaxseed'],
  '2024.0684': ['Семена льна', 'Зығыр тұқымы', 'Flax seed'],
  '2023.2262': ['Семена льна', 'Зығыр тұқымы', 'Linseed'],
  '2023.1615': ['Коричневые семена льна', 'Қоңыр зығыр тұқымы', 'Brown linseed'],
  '2023.1603': ['Семена льна', 'Зығыр тұқымы', 'Linseed'],
  '2023.1248': ['Семена льна', 'Зығыр тұқымы', 'Flax seeds'],
  '2023.0312': ['Зелёная чечевица', 'Жасыл жасымық', 'Green lentils'],
  '2023.0261': ['Семена льна', 'Зығыр тұқымы', 'Flax seeds'],
  '2022.3968': ['Молотые коричневые семена льна', 'Ұнтақталған қоңыр зығыр тұқымы', 'Milled brown flaxseed'],
  '2020.3368': ['Пропаренные семена льна (корм для лошадей)', 'Буға өңделген зығыр тұқымы (жылқы жемі)', 'Steamed flax seeds (horse feed)'],
  '2020.2414': ['Красная и зелёная чечевица', 'Қызыл және жасыл жасымық', 'Red and green lentils'],
  '2026.8321': ['Кукуруза для попкорна', 'Попкорнға арналған жүгері', 'Maize for popping'],
  '2026.7199': ['Филе меч-рыбы в оливковом масле', 'Зәйтүн майындағы семсербалық филесі', 'Swordfish fillets in olive oil'],
  '2026.6356': ['БАД с креатином', 'Креатині бар биологиялық белсенді қоспа', 'Creatine food supplement'],
  '2026.2572': ['Устрицы', 'Устрицалар', 'Oysters'],
  '2026.0179': ['Детская смесь', 'Нәрестелерге арналған қоспа', 'Infant formula'],
  '2025.10026': ['Ксантановая камедь', 'Ксантан шайыры', 'Xanthan gum'],
  '2025.10008': ['Замороженный лосось', 'Мұздатылған албырт', 'Frozen salmon'],
  '2025.9962': ['Детская смесь', 'Нәрестелерге арналған қоспа', 'Infant formula'],
  '2025.9647': ['Стеклянная кружка', 'Шыны саптыаяқ', 'Glass mug'],
  '2025.7687': ['Зелёная спаржа', 'Жасыл спаржа', 'Green asparagus'],
  '2025.1712': ['Устрицы', 'Устрицалар', 'Oysters'],
  '2024.8288': ['Фисташковый порошок', 'Пісте ұнтағы', 'Pistachio powder'],
  '2024.2289': ['БАД с DAO', 'DAO биологиялық белсенді қоспасы', 'DAO food supplement'],
  '2024.6540': ['Молотая корица', 'Ұнтақталған даршын', 'Ground cinnamon'],
  '2024.6052': ['Пиво', 'Сыра', 'Beer'],
  '2024.0800': ['Устрицы', 'Устрицалар', 'Oysters'],
  '2024.0290': ['Шоколадный батончик', 'Шоколад батончигі', 'Chocolate bar'],
  '2023.8139': ['Замороженная брокколи', 'Мұздатылған брокколи', 'Frozen broccoli'],
  '2023.6695': ['БАД', 'Биологиялық белсенді қоспа', 'Food supplement'],
  '2023.6261': ['БАДы', 'Биологиялық белсенді қоспалар', 'Food supplements'],
  '2023.6144': ['Авокадо', 'Авокадо', 'Avocado'],
  '2023.6107': ['БАД Allnutrition Alpha GPC', 'Allnutrition Alpha GPC қоспасы', 'Allnutrition Alpha GPC supplement'],
  '2023.1166': ['БАД 5-HTP', '5-HTP қоспасы', '5-HTP supplement'],
  '2022.5934': ['Мини-спаржа', 'Шағын спаржа', 'Mini asparagus'],
  '2022.3786': ['Бумажные трубочки', 'Қағаз түтікшелер', 'Paper straws'],
  '2022.3269': ['Стеклянные стаканы', 'Шыны стақандар', 'Drinking glasses'],
  '2022.2452': ['Шоколадные изделия', 'Шоколад өнімдері', 'Chocolate products'],
  '2022.1822': ['Мороженое Twix и Bounty', 'Twix және Bounty балмұздағы', 'Twix and Bounty ice cream'],
  '2022.1799': ['Шоколад', 'Шоколад', 'Chocolate'],
  '2021.4029': ['Камедь рожкового дерева (E410)', 'Шаян ағашы шайыры (E410)', 'Locust bean gum (E410)'],
  '2021.3976': ['Мороженое', 'Балмұздақ', 'Ice cream'],
  '2021.3681': ['Камедь рожкового дерева (E410)', 'Шаян ағашы шайыры (E410)', 'Locust bean gum (E410)'],
  '2021.3552': ['Дорожная кружка', 'Жол саптыаяғы', 'Travel cup'],
  '2021.2799': ['Брокколи', 'Брокколи', 'Broccoli'],
  '2021.2738': ['Набор кухонных принадлежностей', 'Ас үй құралдарының жиынтығы', 'Kitchen tool set'],
  '2021.1732': ['Лаймы', 'Лаймдар', 'Limes'],
  '2021.0952': ['Леденцы на палочке', 'Таяқшадағы кәмпиттер', 'Lollipops'],
  '2020.5365': ['Кунжутное масло', 'Күнжіт майы', 'Sesame oil'],
  '2020.4658': ['Детские столовые приборы', 'Балаларға арналған ас құралдары', 'Children’s cutlery'],
  '2020.3136': ['Куриные окорочка', 'Тауық сандары', 'Chicken quarters'],
  '2020.2751': ['Леденцы с CBD', 'CBD қосылған кәмпиттер', 'CBD lollipops'],
  '2020.1017': ['Замороженные продукты', 'Мұздатылған өнімдер', 'Frozen products'],
  '2019.3068': ['Острый молотый перец', 'Ащы ұнтақ бұрыш', 'Ground hot pepper'],
};

const CATEGORIES = {
  'nuts, nut products and seeds': ['Орехи и семена', 'Жаңғақтар мен тұқымдар', 'Nuts and seeds'],
  'cereals and bakery products': ['Зерновые и выпечка', 'Дәнді дақылдар мен нан өнімдері', 'Cereals and bakery'],
  'feed materials': ['Корма', 'Жемдер', 'Feed'],
  'feed additives': ['Кормовые добавки', 'Жем қоспалары', 'Feed additives'],
  confectionery: ['Кондитерские изделия', 'Кондитерлік өнімдер', 'Confectionery'],
  'alcoholic beverages': ['Алкогольные напитки', 'Алкогольді сусындар', 'Alcoholic beverages'],
  'other food product / mixed': ['Прочие продукты', 'Басқа өнімдер', 'Other foods'],
  'fruits and vegetables': ['Фрукты и овощи', 'Жемістер мен көкөністер', 'Fruits and vegetables'],
  'fish and fish products': ['Рыба', 'Балық', 'Fish'],
  'dietetic foods, food supplements and fortified foods': ['БАДы и диетическое питание', 'ББҚ және диеталық тамақ', 'Food supplements'],
  'bivalve molluscs and products thereof': ['Моллюски', 'Моллюскалар', 'Bivalve molluscs'],
  'food additives and flavourings': ['Пищевые добавки', 'Тағамдық қоспалар', 'Additives and flavourings'],
  'food contact materials': ['Посуда и упаковка', 'Ыдыс-аяқ пен қаптама', 'Food contact materials'],
  'herbs and spices': ['Специи', 'Дәмдеуіштер', 'Herbs and spices'],
  'cocoa and cocoa preparations, coffee and tea': ['Какао, кофе и чай', 'Какао, кофе және шай', 'Cocoa, coffee and tea'],
  'ices and desserts': ['Мороженое и десерты', 'Балмұздақ пен десерттер', 'Ices and desserts'],
  'fats and oils': ['Масла и жиры', 'Майлар', 'Fats and oils'],
  'poultry meat and poultry meat products': ['Мясо птицы', 'Құс еті', 'Poultry meat'],
};

const CLASSIFICATIONS = {
  'alert notification': ['alert', 'Тревожное уведомление', 'Дабыл хабарламасы', 'Alert notification'],
  'border rejection notification': ['border', 'Отказ на границе', 'Шекарадан қайтарылды', 'Border rejection'],
  'information notification for follow-up': ['followup', 'Информационное: на контроль', 'Ақпараттық: бақылауға', 'Information for follow-up'],
  'information notification for attention': ['attention', 'Информационное: к сведению', 'Ақпараттық: назарға', 'Information for attention'],
};

const RISKS = {
  serious: ['serious', 'Серьёзный риск', 'Елеулі қауіп', 'Serious'],
  'potentially serious': ['potentially_serious', 'Возможно серьёзный риск', 'Елеулі болуы мүмкін қауіп', 'Potentially serious'],
  'potential risk': ['potential', 'Возможный риск', 'Ықтимал қауіп', 'Potential risk'],
  'not serious': ['not_serious', 'Несерьёзный риск', 'Елеулі емес қауіп', 'Not serious'],
  'no risk': ['none', 'Риска нет', 'Қауіп жоқ', 'No risk'],
  undecided: ['undecided', 'Риск не определён', 'Қауіп анықталмаған', 'Undecided'],
};

/** Меры сведены к десяти видам — от самых строгих к самым мягким. Первое совпадение выигрывает. */
const MEASURES = [
  ['recall', 'Отзыв у покупателей', 'Сатып алушылардан кері қайтарып алу', 'Recall from consumers', /recall from consumer/i],
  ['warning', 'Публичное предупреждение', 'Жария ескерту', 'Public warning', /public warning/i],
  ['withdrawal', 'Изъятие из продажи', 'Сатылымнан алу', 'Withdrawal from the market', /withdrawal/i],
  // «Вернуть или уничтожить» — решение ещё не принято; ни «уничтожено», ни «возвращено» не утверждаем.
  ['return_or_destroy', 'Возврат или уничтожение', 'Қайтару немесе жою', 'Return or destruction', /redispatched or destroyed/i],
  ['destruction', 'Уничтожение', 'Жою', 'Destruction', /destruction|destroyed/i],
  ['redispatch', 'Возврат отправителю', 'Жіберушіге қайтару', 'Returned to sender', /re-?dispatch|return to consignor/i],
  ['detention', 'Задержание партии', 'Партияны ұстау', 'Consignment detained', /detention|detained|seizure/i],
  ['ban', 'Запрет продажи', 'Сатуға тыйым', 'Sales ban', /prohibition|removal of online/i],
  ['informing', 'Оповещение участников', 'Қатысушыларды хабардар ету', 'Parties informed', /informing|monitoring/i],
  ['none', 'Меры не потребовались', 'Шара қажет болмады', 'No action needed', /no stock|no action|release to the market/i],
];

const TYPES = {
  food: ['food', 'Пищевой продукт', 'Тағам өнімі', 'Food'],
  feed: ['feed', 'Корм', 'Жем', 'Feed'],
  'food contact material': ['fcm', 'Посуда и упаковка', 'Ыдыс-аяқ пен қаптама', 'Food contact material'],
};

const SUBSTANCES = {
  cyanide: ['цианиды (синильная кислота)', 'цианидтер (синиль қышқылы)'],
  'erucic acid': ['эруковая кислота', 'эрук қышқылы'],
  'trans fatty acids': ['трансжирные кислоты', 'транс май қышқылдары'],
  clothianidin: ['клотианидин', 'клотианидин'],
  Imidaclopride: ['имидаклоприд', 'имидаклоприд'],
  imidacloprid: ['имидаклоприд', 'имидаклоприд'],
  haloxyfop: ['галоксифоп', 'галоксифоп'],
  chlorpyrifos: ['хлорпирифос', 'хлорпирифос'],
  propiconazole: ['пропиконазол', 'пропиконазол'],
  triadimenol: ['триадименол', 'триадименол'],
  flubendiamide: ['флубендиамид', 'флубендиамид'],
  spiroxamine: ['спироксамин', 'спироксамин'],
  'fluazifop-P': ['флуазифоп-П', 'флуазифоп-П'],
  acetamiprid: ['ацетамиприд', 'ацетамиприд'],
  methomyl: ['метомил', 'метомил'],
  chlorate: ['хлорат', 'хлорат'],
  'ethylene oxide': ['оксид этилена', 'этилен оксиді'],
  '2-chloroethanol': ['2-хлорэтанол', '2-хлорэтанол'],
  'ochratoxin A': ['охратоксин A', 'охратоксин A'],
  'T-2 toxin': ['токсин T-2', 'T-2 токсині'],
  cereulide: ['цереулид', 'цереулид'],
  'tropane alkaloids': ['тропановые алкалоиды', 'тропан алкалоидтары'],
  lead: ['свинец', 'қорғасын'],
  cadmium: ['кадмий', 'кадмий'],
  mercury: ['ртуть', 'сынап'],
  'primary aromatic amines': ['первичные ароматические амины', 'біріншілік ароматты аминдер'],
  'genetically modified': ['незарегистрированный ГМО', 'тіркелмеген ГМО'],
  'cannabidiol (CBD)': ['каннабидиол (CBD)', 'каннабидиол (CBD)'],
  norovirus: ['норовирус', 'норовирус'],
  Salmonella: ['сальмонелла', 'сальмонелла'],
  'Salmonella Enteritidis': ['сальмонелла Enteritidis', 'сальмонелла Enteritidis'],
  'Salmonella typhimurium': ['сальмонелла Typhimurium', 'сальмонелла Typhimurium'],
  'Salmonella Isangi': ['сальмонелла Isangi', 'сальмонелла Isangi'],
  'foreign body/ies': ['посторонние предметы', 'бөгде заттар'],
  irradiation: ['облучение', 'сәулелендіру'],
  deterioration: ['порча', 'бұзылу'],
};

const COUNTRIES = {
  KZ: ['Казахстан', 'Қазақстан', 'Kazakhstan'],
  AT: ['Австрия', 'Австрия', 'Austria'],
  BE: ['Бельгия', 'Бельгия', 'Belgium'],
  BR: ['Бразилия', 'Бразилия', 'Brazil'],
  CA: ['Канада', 'Канада', 'Canada'],
  CH: ['Швейцария', 'Швейцария', 'Switzerland'],
  CN: ['Китай', 'Қытай', 'China'],
  CZ: ['Чехия', 'Чехия', 'Czechia'],
  DE: ['Германия', 'Германия', 'Germany'],
  DK: ['Дания', 'Дания', 'Denmark'],
  EE: ['Эстония', 'Эстония', 'Estonia'],
  ES: ['Испания', 'Испания', 'Spain'],
  EU: ['Еврокомиссия', 'Еуропалық комиссия', 'European Commission'],
  FI: ['Финляндия', 'Финляндия', 'Finland'],
  FR: ['Франция', 'Франция', 'France'],
  GB: ['Великобритания', 'Ұлыбритания', 'United Kingdom'],
  HR: ['Хорватия', 'Хорватия', 'Croatia'],
  HU: ['Венгрия', 'Венгрия', 'Hungary'],
  IE: ['Ирландия', 'Ирландия', 'Ireland'],
  IN: ['Индия', 'Үндістан', 'India'],
  IT: ['Италия', 'Италия', 'Italy'],
  KE: ['Кения', 'Кения', 'Kenya'],
  LT: ['Литва', 'Литва', 'Lithuania'],
  LV: ['Латвия', 'Латвия', 'Latvia'],
  MT: ['Мальта', 'Мальта', 'Malta'],
  NL: ['Нидерланды', 'Нидерланд', 'Netherlands'],
  NO: ['Норвегия', 'Норвегия', 'Norway'],
  PE: ['Перу', 'Перу', 'Peru'],
  PL: ['Польша', 'Польша', 'Poland'],
  PT: ['Португалия', 'Португалия', 'Portugal'],
  RO: ['Румыния', 'Румыния', 'Romania'],
  SE: ['Швеция', 'Швеция', 'Sweden'],
  SI: ['Словения', 'Словения', 'Slovenia'],
  SM: ['Сан-Марино', 'Сан-Марино', 'San Marino'],
  TR: ['Турция', 'Түркия', 'Türkiye'],
  UO: ['Происхождение неизвестно', 'Шығу тегі белгісіз', 'Unknown origin'],
  VN: ['Вьетнам', 'Вьетнам', 'Vietnam'],
};

// ---------- сбор ----------

async function post(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function get(path) {
  const res = await fetch(`${API}${path}`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

/** Все уведомления по фильтру страны, страницами по 100. */
async function search(filter) {
  const all = [];
  for (let page = 1; ; page++) {
    const data = await post('/notification/search/consolidated/en/', {
      parameters: { pageNumber: page, itemsPerPage: 100 },
      [filter]: [KAZAKHSTAN],
    });
    all.push(...data.notifications);
    if (page >= data.totalPages) return all;
  }
}

const missing = new Set();
const tri = (row, key) => {
  if (row) return { ru: row[0], kk: row[1], en: row[2] };
  missing.add(key);
  return { ru: key, kk: key, en: key };
};
const clean = (text) => (text ?? '').replace(/\s+/g, ' ').trim();

/** «16-09-2026 14:40:23» → «2026-09-16». */
const isoDate = (text) => `${text.slice(6, 10)}-${text.slice(3, 5)}-${text.slice(0, 2)}`;

function hazardOf(ref, findings) {
  if (HAZARD_BY_REF[ref]) return HAZARD_BY_REF[ref];
  for (const finding of findings) {
    for (const [re, key] of HAZARD_RULES) if (re.test(finding.name)) return key;
  }
  missing.add(`опасность ${ref}`);
  return 'other';
}

/** Вещество из названия находки: «erucic acid - too high content - composition» → «erucic acid». */
function substance(name) {
  const head = clean(name.split(' - ')[0]).replace(/ unauthorised substance$/i, '');
  if (/^Salmonella$/i.test(head) && /Agona/.test(name)) return 'Salmonella';
  return head;
}

/** Результат без погрешности: «106 ± 11», «0,042 +/- 0,021» → «106», «0,042». */
const number = (text) => clean(text).replace(/\s*(±|\+\/-).*$/, '');

// Микробиологию RASFF пишет словами: «detected /25g», «Pozitiv», «not present /25g». Такие значения
// сводятся к меткам, которые экран переводит: @detected — обнаружено, @absent — не допускается.
const DETECTED = /^(detected|present|presence|pozitiv|positive)/i;
const ABSENT = /^(not present|not detected|absence|nicht nachweisbar|negative)/i;
const unitOf = (text) => clean(text).replace(/ - pp[mb]$/, '');

function finding(raw) {
  const s = substance(raw.name);
  const known = SUBSTANCES[s];
  if (!known) missing.add(`вещество «${s}»`);
  const result = clean(raw.analyticalResult);
  const max = clean(raw.maxPermittedLvlQuantities);
  const unit = unitOf(raw.unit);
  return {
    s: { ru: known?.[0] ?? s, kk: known?.[1] ?? s, en: s },
    ...(DETECTED.test(result) ? { r: '@detected' } : result ? { r: number(result), u: unit } : {}),
    ...(ABSENT.test(max) ? { m: '@absent' } : max ? { m: number(max), mu: unitOf(raw.maxPermittedLvlUnit) || unit } : {}),
  };
}

function measures(list) {
  const keys = new Set();
  for (const m of list ?? []) {
    const text = m.actionTaken?.description ?? '';
    const hit = MEASURES.find((row) => row[4].test(text));
    if (hit) keys.add(hit[0]);
  }
  return MEASURES.map((row) => row[0]).filter((key) => keys.has(key));
}

function unique(list) {
  const seen = new Set();
  return list.filter((f) => {
    const key = `${f.s.en}|${f.r ?? ''}|${f.m ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function main() {
  const lists = [
    ['origin', await search('originCountry')],
    ['distribution', await search('distributionCountry')],
  ];
  const items = [];
  const seen = new Set();
  for (const [role, list] of lists) {
    for (const n of list) {
      if (seen.has(n.notifId)) continue;
      seen.add(n.notifId);
      const d = await get(`/notification/view/id/${n.notifId}/`);
      await new Promise((r) => setTimeout(r, 250)); // бережём публичный сервер
      const product = d.product ?? {};
      const found = (product.findings ?? []).filter((f) => f.name);
      const type = TYPES[n.productType?.description];
      const cls = CLASSIFICATIONS[n.notificationClassification?.description];
      const risk = RISKS[n.riskDecision?.description];
      if (!type) missing.add(`тип «${n.productType?.description}»`);
      if (!cls) missing.add(`вид «${n.notificationClassification?.description}»`);
      if (!risk) missing.add(`риск «${n.riskDecision?.description}»`);
      if (!PRODUCTS[n.reference]) missing.add(`продукт ${n.reference} «${clean(product.description)}»`);
      const category = n.productCategory?.description ?? '';
      if (!CATEGORIES[category]) missing.add(`категория «${category}»`);
      const countries = [n.notifyingCountry?.isoCode, ...(n.originCountries ?? []).map((c) => c.isoCode)];
      for (const iso of countries) if (iso && !COUNTRIES[iso]) missing.add(`страна ${iso}`);
      items.push({
        id: n.notifId,
        ref: n.reference,
        date: isoDate(n.ecValidationDate),
        role,
        type: type?.[0] ?? 'food',
        category,
        cls: cls?.[0] ?? 'attention',
        risk: risk?.[0] ?? 'undecided',
        hazard: hazardOf(n.reference, found),
        product: PRODUCTS[n.reference]
          ? { ru: PRODUCTS[n.reference][0], kk: PRODUCTS[n.reference][1], en: PRODUCTS[n.reference][2] }
          : { ru: clean(product.description), kk: clean(product.description), en: clean(product.description) },
        notifier: n.notifyingCountry?.isoCode ?? 'EU',
        origins: (n.originCountries ?? []).map((c) => c.isoCode),
        findings: unique(found.map(finding)),
        measures: measures(product.measures),
      });
    }
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);

  const usedCountries = new Set(items.flatMap((i) => [i.notifier, ...i.origins]));
  const usedCategories = new Set(items.map((i) => i.category));
  const data = {
    source: 'RASFF Window, European Commission',
    url: WINDOW,
    fetched: new Date().toISOString().slice(0, 10),
    labels: {
      hazards: HAZARDS,
      categories: Object.fromEntries([...usedCategories].map((c) => [c, tri(CATEGORIES[c], c)])),
      countries: Object.fromEntries([...usedCountries].sort().map((c) => [c, tri(COUNTRIES[c], c)])),
      classifications: Object.fromEntries(Object.values(CLASSIFICATIONS).map((r) => [r[0], { ru: r[1], kk: r[2], en: r[3] }])),
      risks: Object.fromEntries(Object.values(RISKS).map((r) => [r[0], { ru: r[1], kk: r[2], en: r[3] }])),
      measures: Object.fromEntries(MEASURES.map((r) => [r[0], { ru: r[1], kk: r[2], en: r[3] }])),
      types: Object.fromEntries(Object.values(TYPES).map((r) => [r[0], { ru: r[1], kk: r[2], en: r[3] }])),
    },
    items,
  };
  writeFileSync(OUT, `${JSON.stringify(data)}\n`);
  const byRole = (role) => items.filter((i) => i.role === role).length;
  console.log(`rasff.json: ${items.length} уведомлений (из Казахстана ${byRole('origin')}, в Казахстан ${byRole('distribution')})`);
  if (missing.size) console.log(`Без перевода — допишите словари в scripts/build-rasff.mjs:\n  ${[...missing].join('\n  ')}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
