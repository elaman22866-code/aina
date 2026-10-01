// Локальный режим: вопрос разбирается правилами, отвечают те же инструменты, текст — по шаблону.

import { answerLocally, parseQuestion } from './local';
import { TermResolver } from './resolve';
import { SUGGESTIONS } from './suggestions';
import { DICTIONARY, LEXICON, openTestCatalog, testContext } from './test-support';
import { tr } from './text';
import { createAssistantTools } from './tools';

const resolver = new TermResolver(LEXICON, DICTIONARY, 'ru');
const parse = (question: string) => parseQuestion(question, (term) => resolver.judge(term));

describe('разбор вопроса', () => {
  it('«Шоколад без пальмового масла»', () => {
    expect(parse('Шоколад без пальмового масла')).toMatchObject({
      kind: 'search',
      args: { query: 'шоколад', exclude: ['пальмового масла'] },
    });
  });

  it('«Что такое E621?» — объяснение добавки', () => {
    expect(parse('Что такое E621?')).toEqual({ kind: 'explain', query: 'E621' });
    expect(parse('E621 деген не?')).toEqual({ kind: 'explain', query: 'E621' });
    expect(parse('What is E621?')).toEqual({ kind: 'explain', query: 'E621' });
    expect(parse('чем вреден глутамат натрия')).toEqual({ kind: 'explain', query: 'глутамат натрия' });
  });

  it('«Халал-колбаса в Казахстане» — два фильтра и название', () => {
    const expected = { kind: 'search', args: { halal: true, onKzShelf: true } };
    expect(parse('Халал-колбаса в Казахстане')).toMatchObject({ ...expected, args: { ...expected.args, query: 'колбаса' } });
    expect(parse('Қазақстандағы халал шұжық')).toMatchObject({ ...expected, args: { ...expected.args, query: 'шұжық' } });
    expect(parse('Halal sausage in Kazakhstan')).toMatchObject({ ...expected, args: { ...expected.args, query: 'sausage' } });
  });

  it('«Сравни два йогурта» — сравнение двух лучших по запросу', () => {
    expect(parse('Сравни два йогурта')).toEqual({ kind: 'compare', queries: ['йогурта'] });
    expect(parse('Екі йогуртты салыстыр')).toEqual({ kind: 'compare', queries: ['йогуртты'] });
    expect(parse('Compare two yogurts')).toEqual({ kind: 'compare', queries: ['yogurts'] });
    expect(parse('что лучше: рахат или баян сулу')).toEqual({ kind: 'compare', queries: ['рахат', 'баян сулу'] });
  });

  it('штрихкоды', () => {
    expect(parse('4870144749945')).toEqual({ kind: 'product', barcode: '4870144749945' });
    expect(parse('сравни 4870144749945 и 4870144005355')).toEqual({
      kind: 'compare',
      barcodes: ['4870144749945', '4870144005355'],
    });
  });

  it('исключения на трёх языках', () => {
    expect(parse('Пальма майынсыз шоколад')).toMatchObject({ args: { query: 'шоколад', exclude: ['пальма майын'] } });
    expect(parse('қантсыз печенье')).toMatchObject({ args: { query: 'печенье', exclude: ['қант'] } });
    expect(parse('chocolate without palm oil')).toMatchObject({ args: { query: 'chocolate', exclude: ['palm oil'] } });
    expect(parse('gluten free bread')).toMatchObject({ args: { query: 'bread', exclude: ['gluten'] } });
  });

  it('после «без» берётся ровно столько слов, сколько узнал словарь', () => {
    expect(parse('без глютена хлеб')).toMatchObject({ args: { query: 'хлеб', exclude: ['глютена'] } });
    expect(parse('шоколад без пальмового масла и сахара')).toMatchObject({
      args: { query: 'шоколад', exclude: ['пальмового масла', 'сахара'] },
    });
    expect(parse('печенье без добавленного сахара')).toMatchObject({ args: { query: 'печенье', exclude: ['сахара'] } });
    expect(parse('йогурт без добавок и красителей')).toMatchObject({
      args: { query: 'йогурт', exclude: ['добавок', 'красителей'] },
    });
    // Не узнали — не выбрасываем молча: слово уйдёт в ответ «не удалось понять».
    expect(parse('шоколад без кракозябры')).toMatchObject({ args: { query: 'шоколад', exclude: ['кракозябры'] } });
  });

  it('флаги: мои аллергены, мало сахара и соли', () => {
    expect(parse('какой шоколад подходит мне')).toMatchObject({ args: { query: 'шоколад', excludeMyAllergens: true } });
    expect(parse('йогурт с низким содержанием сахара')).toMatchObject({ args: { query: 'йогурт', maxSugar: 5 } });
    expect(parse('колбаса мало соли')).toMatchObject({ args: { query: 'колбаса', maxSalt: 0.3 } });
  });

  it('приветствие и пустота — подсказка, а не поиск', () => {
    expect(parse('Привет!')).toEqual({ kind: 'help' });
    expect(parse('   ')).toEqual({ kind: 'help' });
    expect(parse('найди, пожалуйста')).toEqual({ kind: 'help' });
  });
});

describe('общие вопросы покупателя и реестр нарушений', () => {
  it('справка: темы на трёх языках', () => {
    const cases: [string, string][] = [
      ['Что такое Nutri-Score?', 'nutriscore'],
      ['nutri-score', 'nutriscore'],
      ['Что значит ультрапереработанный продукт?', 'nova'],
      ['Ультраөңделген өнім деген не?', 'nova'],
      ['What is an ultra-processed food?', 'nova'],
      ['Что значит «может содержать следы»?', 'traces'],
      ['«Іздері болуы мүмкін» деген не?', 'traces'],
      ['Как читать состав на упаковке?', 'label'],
      ['Қаптамадағы құрамды қалай оқу керек?', 'label'],
      ['How do I read the ingredients on a pack?', 'label'],
      ['Сколько сахара можно в день?', 'sugar'],
      ['Күніне қанша қант жеуге болады?', 'sugar'],
      ['норма соли в день', 'salt'],
      ['Как считается оценка?', 'score'],
      ['Что такое Е-добавки?', 'additives'],
      ['Что такое халал?', 'halal'],
    ];
    for (const [question, topic] of cases) expect([question, parse(question)]).toEqual([question, { kind: 'faq', topic }]);
  });

  it('поиск и объяснение добавки не принимаются за справку', () => {
    expect(parse('Халал-колбаса в Казахстане').kind).toBe('search');
    expect(parse('йогурт без добавок').kind).toBe('search');
    expect(parse('йогурт с низким содержанием сахара').kind).toBe('search');
    expect(parse('Что такое E621?')).toEqual({ kind: 'explain', query: 'E621' });
    expect(parse('Чем вредно пальмовое масло?')).toEqual({ kind: 'explain', query: 'пальмовое масло' });
  });

  it('реестр: по названию, по штрихкоду и самые частые нарушители', () => {
    const masloDel = { kind: 'registry', producer: 'масло дел', barcode: null };
    expect(parse('Есть ли нарушения у производителя «Масло-Дел»?')).toEqual(masloDel);
    expect(parse('«Масло-Дел» өндірушісінде бұзушылық бар ма?')).toEqual(masloDel);
    expect(parse('Does «Масло-Дел» have violations?')).toEqual(masloDel);
    const top = { kind: 'registry', producer: null, barcode: null };
    expect(parse('Кто злостные нарушители?')).toEqual(top);
    expect(parse('Жүйелі бұзушылар кімдер?')).toEqual(top);
    expect(parse('Who are the repeat offenders?')).toEqual(top);
    expect(parse('нарушения у 4813186011434')).toEqual({ kind: 'registry', producer: null, barcode: '4813186011434' });
  });
});

const catalog = openTestCatalog();
const describeCatalog = catalog ? describe : describe.skip;

describeCatalog('новые вопросы на настоящем каталоге', () => {
  const tools = createAssistantTools(testContext(catalog!));

  it.each(['ru', 'kk', 'en'] as const)('каждая подсказка экрана получает ответ по существу [%s]', async (lang) => {
    const own = createAssistantTools(testContext(catalog!, { lang }));
    // Начало ответа «не нашёл производителя» — до места, куда подставляется название.
    const notFound = tr(lang, 'asstRegNotFound', { query: '\u0000' }).split('\u0000')[0];
    for (const group of SUGGESTIONS) {
      for (const key of group.questions) {
        const question = tr(lang, key);
        const intent = parseQuestion(question, (term) => own.resolver.judge(term));
        const answer = await answerLocally(question, own, lang);
        // Ответ по существу: найдено, объяснено или сравнено — а не «не понял» и не «ничего нет».
        const meaningful =
          intent.kind === 'search'
            ? answer.products.length > 0
            : intent.kind === 'compare'
              ? answer.products.length >= 2
              : intent.kind === 'explain'
                ? own.explain(intent.query) !== null
                : intent.kind === 'registry'
                  ? !answer.text.startsWith(notFound)
                  : intent.kind === 'faq';
        expect([question, intent.kind, meaningful]).toEqual([question, intent.kind, true]);
      }
    }
  });

  it('справка — текстом из src/i18n', async () => {
    expect((await answerLocally('Что такое Nutri-Score?', tools, 'ru')).text).toMatch(/^Nutri-Score — оценка пищевой ценности/);
    expect((await answerLocally('Сколько сахара можно в день?', tools, 'ru')).text).toMatch(/^ВОЗ советует/);
  });

  it('реестр: Масло-Дел, злостные нарушители и товар производителя из реестра', async () => {
    const masloDel = await answerLocally('Есть ли нарушения у производителя «Масло-Дел»?', tools, 'ru');
    expect(masloDel.text).toMatch(
      /^Нашёл в реестре нарушений:\n• ТОО «Масло-Дел» \(Казахстан\): 140 записей \(2025 — 112, 2026 — 28\), опасных — \d+; злостный нарушитель\./,
    );
    expect(masloDel.text).toContain('ООО «Маслодел» (Россия)');

    const top = await answerLocally('Кто злостные нарушители?', tools, 'ru');
    expect(top.text).toMatch(/^Больше всего записей в реестре нарушений за 2025–2026 годы:\n1\. ТОО «Масло-Дел» \(Казахстан\): 140 записей/);
    expect(top.text).toContain('Злостных нарушителей (3 и более записей в одном году) — 148.');

    const product = await answerLocally('Нарушения у 4813186011434', tools, 'ru');
    expect(product.text).toContain('• Брестский мясокомбинат: 9 записей');
    expect(product.text).toContain('Это не значит, что нарушение нашли именно у этого товара.');
    expect(product.products).toHaveLength(1);

    const missing = await answerLocally('нарушения у Кракозябра', tools, 'ru');
    expect(missing.text).toMatch(/^В реестре нарушений не нашёл производителя «кракозябра»/);
  });

  it('ответ о товаре: степень переработки и производитель из реестра', async () => {
    const answer = await answerLocally('4813186011434', tools, 'ru');
    expect(answer.text).toMatch(/Степень переработки: [1-4] — /);
    expect(answer.text).toContain('Производитель есть в реестре нарушений: Брестский мясокомбинат — 9 записей.');
  });
});

describeCatalog('ответ по шаблону на настоящем каталоге', () => {
  const tools = createAssistantTools(testContext(catalog!));

  it('что такое E621', async () => {
    const answer = await answerLocally('Что такое E621?', tools, 'ru');
    expect(answer.text).toMatch(/^E621 — глутамат натрия\. Оценка приложения: Есть оговорки\. EFSA/);
    expect(answer.products).toEqual([]);
  });

  it('шоколад без пальмового масла', async () => {
    const answer = await answerLocally('Шоколад без пальмового масла', tools, 'ru');
    expect(answer.products.length).toBeGreaterThan(0);
    expect(answer.text).toContain('«шоколад»');
    expect(answer.text).toContain('без: пальмовое масло');
  });

  it('халал колбаса — с карточками товаров', async () => {
    const answer = await answerLocally('Халал-колбаса в Казахстане', tools, 'ru');
    expect(answer.products.length).toBeGreaterThan(0);
    expect(answer.text).toMatch(/Условия: халал · продаётся в Казахстане/);
  });

  it('сравнение двух йогуртов — с цифрами, если они есть в каталоге', async () => {
    const answer = await answerLocally('Сравни два йогурта', tools, 'ru');
    expect(answer.products).toHaveLength(2);
    expect(answer.text).toMatch(/^Сравнение по данным каталога/);
    const lines = answer.text.split('\n').filter((line) => line.startsWith('• '));
    expect(lines).toHaveLength(2);
    expect(lines.every((line) => /сахар .+ г/.test(line))).toBe(true);
  });

  it('аллерген в запросе — напоминание сверяться с этикеткой', async () => {
    const answer = await answerLocally('печенье без глютена', tools, 'ru');
    if (answer.products.length) expect(answer.text).toMatch(/сверяйтесь с составом на упаковке/);
  });

  it('ответ на языке пользователя', async () => {
    const kk = createAssistantTools(testContext(catalog!, { lang: 'kk' }));
    expect((await answerLocally('E621 деген не?', kk, 'kk')).text).toMatch(/^E621 — натрий глутаматы\. Қосымшаның бағасы/);

    const en = createAssistantTools(testContext(catalog!, { lang: 'en' }));
    const answer = await answerLocally('Chocolate without palm oil', en, 'en');
    expect(answer.products.length).toBeGreaterThan(0);
    expect(answer.text).toMatch(/^Here is what the catalog has for "chocolate"/);
  });

  it('неизвестный штрихкод и непонятное — честно', async () => {
    expect((await answerLocally('4600000000008', tools, 'ru')).text).toMatch(/в каталоге нет/);
    expect((await answerLocally('шоколад без кракозябры', tools, 'ru')).text).toMatch(/Не удалось понять, что исключить: «кракозябры»/);
  });
});
