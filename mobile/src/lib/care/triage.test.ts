import { EMPTY_ANSWERS, triage, parseHubSymptoms } from './triage';

describe('triage', () => {
  it('ничего не отмечено — уровня нет', () => {
    expect(triage(EMPTY_ANSWERS).level).toBe('none');
  });

  it('тошнота и понос без тревожных признаков — наблюдать дома', () => {
    expect(triage({ ...EMPTY_ANSWERS, common: ['nausea', 'diarrhea'], fever: 'low' }).level).toBe('mild');
  });

  it('любой красный флаг — срочно, и флаг назван', () => {
    const result = triage({ ...EMPTY_ANSWERS, common: ['nausea'], redFlags: ['vision'] });
    expect(result.level).toBe('emergency');
    expect(result.redFlags).toEqual(['vision']);
  });

  it('кровь в стуле срочнее, чем высокая температура', () => {
    expect(triage({ ...EMPTY_ANSWERS, fever: 'high', redFlags: ['bloodStool'] }).level).toBe('emergency');
  });

  it('высокая температура, обезвоживание или три дня болезни — к врачу', () => {
    expect(triage({ ...EMPTY_ANSWERS, fever: 'high' }).doctorReasons).toEqual(['highFever']);
    expect(triage({ ...EMPTY_ANSWERS, dehydration: ['littleUrine'] }).level).toBe('doctor');
    expect(triage({ ...EMPTY_ANSWERS, longerThan3Days: true }).level).toBe('doctor');
  });

  it('ребёнок с поносом — к врачу, а группа риска без симптомов ничего не значит', () => {
    expect(triage({ ...EMPTY_ANSWERS, common: ['diarrhea'], riskGroups: ['child'] })).toMatchObject({
      level: 'doctor',
      doctorReasons: ['riskGroup'],
    });
    expect(triage({ ...EMPTY_ANSWERS, riskGroups: ['pregnant'] }).level).toBe('none');
  });
});

describe('отмеченное на первом экране AINA Care', () => {
  it('читает известные симптомы и выбрасывает чужое', () => {
    expect(parseHubSymptoms('fever,nausea,<script>')).toEqual(expect.arrayContaining(['nausea', 'fever']));
    expect(parseHubSymptoms('fever,nausea,<script>')).toHaveLength(2);
    expect(parseHubSymptoms(undefined)).toEqual([]);
  });

  it('обезвоживание без уточнений ведёт к врачу, а не «наблюдать дома»', () => {
    expect(triage({ ...EMPTY_ANSWERS, dehydration: ['suspected'] }).level).toBe('doctor');
  });
});
