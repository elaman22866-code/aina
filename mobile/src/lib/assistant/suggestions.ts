// Подсказки на пустом экране ассистента — вопросы, которые чаще всего задаёт покупатель у полки:
// подобрать товар, разобраться в этикетке, сравнить и проверить производителя. Отдельно от экрана,
// чтобы тест (local.test.ts) проверял: на каждую подсказку локальный режим отвечает по существу.

import type { MessageKey } from './text';

export const SUGGESTIONS: { title: MessageKey; questions: MessageKey[] }[] = [
  { title: 'asstGroupFind', questions: ['asstAskPalm', 'asstAskYogurt', 'asstAskBaby', 'asstAskHalal'] },
  {
    title: 'asstGroupLearn',
    questions: ['asstAskE621', 'asstAskPalmHarm', 'asstAskTraces', 'asstAskNutriscore', 'asstAskNova', 'asstAskSugar', 'asstAskLabel'],
  },
  { title: 'asstGroupCheck', questions: ['asstAskCompare', 'asstAskBetter', 'asstAskProducer', 'asstAskOffenders'] },
];
