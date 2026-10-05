// Категории «Главной» — круглые плитки над историей, как «Categories» в образце. Нажатие показывает
// подборку из вшитого каталога. Поле `categories` у товаров заполнено редко и вразнобой, поэтому
// подборка строится по названиям, в два шага:
//
// 1. FTS находит кандидатов по корням (одна группа через OR, поиск по началу слова).
// 2. `matchesCategory` оставляет только те, у кого корень начинает «головное» слово названия —
//    тип товара. В названиях много упоминаний состава («с сыром», «с молочной начинкой»), а тип
//    почти всегда стоит первым: «Колбаса молочная» — колбаса, а не молочное. Если первое слово —
//    прилагательное («Жевательные конфеты», «Кофейный напиток»), головным считается и второе.
//
// Корни — русские и казахские: в каталоге есть оба языка. Слово-исключение отсекает ложное начало:
// «сыр» без «сырокопчёной» колбасы, «торт» без «тортильи». «Молоч» в корнях нет: «Молочный шоколад» —
// сладость. categories.test.ts проверяет подборки на настоящем каталоге.

import type { Messages } from '@/i18n';
import type { Tint } from '@/theme';

import type { SearchTerms } from './catalog-queries';

export type CategoryKey = 'dairy' | 'sweets' | 'drinks' | 'snacks' | 'bread' | 'meat' | 'grains' | 'sauces' | 'kids';

export type Category = {
  key: CategoryKey;
  /** Картинка плитки — эмодзи: живые «фото еды» без загрузки картинок и в любой теме */
  emoji: string;
  /** Подложка плитки — только не-светофорные оттенки, соседние плитки разного цвета */
  tint: Tint;
  label: keyof Messages;
  /** Одна группа корней — варианты через OR */
  terms: SearchTerms;
  /** Начала слов, которые похожи на корень, но не из этой категории */
  exclude?: string[];
  /** Признак может стоять где угодно в названии («Сосиски Беккер детские») */
  anywhere?: boolean;
};

export const CATEGORIES: Category[] = [
  {
    key: 'dairy',
    emoji: '🥛',
    tint: 'blue',
    label: 'categoryDairy',
    terms: [
      [
        'молоко', 'кефир', 'йогурт', 'творог', 'творож', 'сметан', 'ряженк', 'айран', 'сливк', 'сливоч',
        'сыр', 'брынз', 'сүт',
      ],
    ],
    exclude: ['сырокопч', 'сыровял'],
  },
  {
    key: 'sweets',
    emoji: '🍫',
    tint: 'pink',
    label: 'categorySweets',
    terms: [['шоколад', 'конфет', 'печенье', 'вафл', 'вафел', 'торт', 'пирожн', 'мармелад', 'зефир', 'халв', 'кәмпит']],
    exclude: ['тортиль'],
  },
  {
    key: 'drinks',
    emoji: '🧃',
    tint: 'teal',
    label: 'categoryDrinks',
    terms: [['сок', 'нектар', 'напит', 'лимонад', 'компот', 'квас', 'вода', 'чай', 'кофе', 'сусын']],
  },
  {
    key: 'snacks',
    emoji: '🥨',
    tint: 'violet',
    label: 'categorySnacks',
    terms: [['чипс', 'сухари', 'крекер', 'снек', 'попкорн', 'орех', 'семечк', 'арахис']],
  },
  {
    key: 'bread',
    emoji: '🍞',
    tint: 'blue',
    label: 'categoryBread',
    terms: [['хлеб', 'лаваш', 'булк', 'багет', 'лепешк', 'круассан', 'нан']],
  },
  {
    key: 'meat',
    emoji: '🍗',
    tint: 'pink',
    label: 'categoryMeat',
    terms: [['колбас', 'сосиск', 'сардельк', 'ветчин', 'мясн', 'фарш', 'пельмен', 'шұжық']],
  },
  {
    key: 'grains',
    emoji: '🌾',
    tint: 'teal',
    label: 'categoryGrains',
    terms: [['круп', 'гречк', 'гречнев', 'рис', 'макарон', 'спагетти', 'лапш', 'овсян', 'хлопь', 'каша', 'жарма', 'күріш']],
    exclude: ['рисунк'],
  },
  {
    key: 'sauces',
    emoji: '🥫',
    tint: 'violet',
    label: 'categorySauces',
    terms: [['соус', 'кетчуп', 'майонез', 'горчиц', 'заправк', 'аджик', 'тұздық']],
  },
  {
    key: 'kids',
    emoji: '🧸',
    tint: 'blue',
    label: 'categoryKids',
    terms: [['детск', 'малыш', 'балалар']],
    anywhere: true,
  },
];

export function categoryByKey(key: CategoryKey): Category {
  return CATEGORIES.find((category) => category.key === key)!;
}

/** Как токенизатор FTS сравнивает буквы: регистр не важен, «ё» и «й» — без точек и кратки. */
export function fold(text: string): string {
  return text.toLowerCase().replaceAll('ё', 'е').replaceAll('й', 'и');
}

/** Служебные слова магазинов перед названием: «Дисконт: Хлеб …» */
const LEADING_NOISE = new Set(['дисконт', 'акция', 'новинка', 'хит']);

/**
 * Окончание прилагательного: «жевательные», «кофейный», «казахстанский», «сливочное». Слова уже
 * прошли `fold`, поэтому «-ый / -ий / -ой» здесь пишутся через «и».
 */
const ADJECTIVE = /(ыи|ии|ои|ая|яя|ое|ее|ые|ие)$/;

/** Головные слова названия: тип товара, по которому решается категория. */
export function headWords(name: string): string[] {
  const words = fold(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  while (words.length && LEADING_NOISE.has(words[0])) words.shift();
  if (!words.length) return [];
  return ADJECTIVE.test(words[0]) && words.length > 1 ? words.slice(0, 2) : words.slice(0, 1);
}

/** Подходит ли товар с таким названием к категории (второй шаг после поиска по корням). */
export function matchesCategory(category: Category, name: string | null): boolean {
  if (!name) return false;
  const words = category.anywhere ? fold(name).split(/[^\p{L}\p{N}]+/u) : headWords(name);
  const roots = category.terms[0].map(fold);
  const exclude = (category.exclude ?? []).map(fold);
  return words.some((word) => roots.some((root) => word.startsWith(root)) && !exclude.some((bad) => word.startsWith(bad)));
}
