// Оценка симптомов при подозрении на пищевое отравление. Это не диагноз: функция только раскладывает
// ответы по трём уровням срочности — по общим «красным флагам» (ВОЗ, CDC, NHS): кровь в стуле,
// признаки ботулизма (двоение в глазах, трудно глотать или дышать, слабость мышц), спутанность сознания,
// невозможность удержать воду, подозрение на ядовитые грибы — срочно, 103 / 112. Высокая температура,
// обезвоживание, понос дольше трёх дней или человек из группы риска — к врачу в ближайшее время.
// Остальное — наблюдать дома и пить, но при любом новом «красном флаге» звонить.

/** Частые симптомы — их отмечают, чтобы описать состояние; сами по себе срочности не дают. */
export const COMMON_SYMPTOMS = ['nausea', 'vomiting', 'diarrhea', 'abdominalPain'] as const;
/** Признаки обезвоживания. */
export const DEHYDRATION_SIGNS = ['suspected', 'dryMouth', 'littleUrine', 'dizziness'] as const;
/** «Красные флаги»: любой из них — срочная помощь. */
export const RED_FLAGS = [
  'bloodStool',
  'breathing',
  'vision',
  'swallowing',
  'muscleWeakness',
  'confusion',
  'severePain',
  'cantDrink',
  'mushrooms',
] as const;
/** Кто переносит отравление тяжелее: ребёнок до 3 лет, беременность, 65+, хронические болезни. */
export const RISK_GROUPS = ['child', 'pregnant', 'elderly', 'chronic'] as const;

export type CommonSymptom = (typeof COMMON_SYMPTOMS)[number];
export type DehydrationSign = (typeof DEHYDRATION_SIGNS)[number];
export type RedFlag = (typeof RED_FLAGS)[number];
export type RiskGroup = (typeof RISK_GROUPS)[number];
export type Fever = 'none' | 'low' | 'high';

export type SymptomAnswers = {
  common: CommonSymptom[];
  fever: Fever;
  dehydration: DehydrationSign[];
  redFlags: RedFlag[];
  riskGroups: RiskGroup[];
  /** Понос или рвота дольше трёх дней */
  longerThan3Days: boolean;
};

export const EMPTY_ANSWERS: SymptomAnswers = {
  common: [],
  fever: 'none',
  dehydration: [],
  redFlags: [],
  riskGroups: [],
  longerThan3Days: false,
};

/** none — ничего не отмечено; mild — наблюдать дома; doctor — к врачу в ближайшее время; emergency — 103 / 112. */
export type TriageLevel = 'none' | 'mild' | 'doctor' | 'emergency';

export type DoctorReason = 'highFever' | 'dehydration' | 'longIllness' | 'riskGroup';

export type Triage = {
  level: TriageLevel;
  /** Какие «красные флаги» привели к emergency — экран называет их, а не просто пугает. */
  redFlags: RedFlag[];
  doctorReasons: DoctorReason[];
};

export function triage(answers: SymptomAnswers): Triage {
  const doctorReasons: DoctorReason[] = [];
  if (answers.fever === 'high') doctorReasons.push('highFever');
  if (answers.dehydration.length > 0) doctorReasons.push('dehydration');
  if (answers.longerThan3Days) doctorReasons.push('longIllness');
  const anySymptom =
    answers.common.length > 0 || answers.fever !== 'none' || answers.dehydration.length > 0 || answers.longerThan3Days;
  // Группа риска сама по себе не болезнь: она поднимает уровень, только если есть симптомы.
  if (anySymptom && answers.riskGroups.length > 0) doctorReasons.push('riskGroup');

  if (answers.redFlags.length > 0) return { level: 'emergency', redFlags: [...answers.redFlags], doctorReasons };
  if (doctorReasons.length > 0) return { level: 'doctor', redFlags: [], doctorReasons };
  return { level: anySymptom ? 'mild' : 'none', redFlags: [], doctorReasons: [] };
}

/** Экстренные номера Казахстана: 103 — скорая медицинская помощь, 112 — единая служба спасения. */
export const EMERGENCY_NUMBERS = { ambulance: '103', unified: '112' } as const;

/** Первый шаг на экране AINA Care: частые симптомы, температура и обезвоживание — одним списком. */
export const HUB_SYMPTOMS = [...COMMON_SYMPTOMS, 'fever', 'dehydration'] as const;
export type HubSymptom = (typeof HUB_SYMPTOMS)[number];

/** «nausea,fever» из адреса экрана оценки — в список известных симптомов. */
export function parseHubSymptoms(value: string | undefined): HubSymptom[] {
  const codes = (value ?? '').split(',');
  return HUB_SYMPTOMS.filter((code) => codes.includes(code));
}
