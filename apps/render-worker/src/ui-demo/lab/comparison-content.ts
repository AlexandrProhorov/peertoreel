import {
  comparisonSlotsSchema,
  type ComparisonCriterion,
  type ComparisonSlots,
} from '../scene-kit/relations/comparison.js';
import type { ComparisonChoice } from './comparison-experiment.js';

/** C0: the model picks the content of a comparison from prose facts. */

export interface ComparisonContentFixture {
  readonly id: string;
  readonly topic: string;
  /** Six to eight prose facts; every number the model may use lives here. */
  readonly facts: readonly string[];
  /** Object labels a valid selection must draw from the facts. */
  readonly objects: readonly string[];
}

const LAPTOPS: ComparisonContentFixture = {
  id: 'laptops',
  topic: 'Ноутбуки для работы',
  facts: [
    'Ноутбук Air стоит 89 990 ₽.',
    'Ноутбук Pro стоит 149 990 ₽.',
    'Ноутбук Studio стоит 219 990 ₽.',
    'Air весит 1.24 кг, Pro — 1.61 кг, Studio — 2.15 кг.',
    'Air держит заряд 18 часов, Pro — 14 часов, Studio — 11 часов.',
    'Диагональ экрана: у Air — 13 дюймов, у Pro — 14 дюймов, у Studio — 16 дюймов.',
    'Все три модели работают на одной операционной системе.',
    'Pro и Studio поддерживают 2 внешних монитора, Air — 1.',
  ],
  objects: ['Air', 'Pro', 'Studio'],
};

const TRIPS: ComparisonContentFixture = {
  id: 'trips',
  topic: 'Куда улететь в январе',
  facts: [
    'Билет туда-обратно: Стамбул — 24 000 ₽, Тбилиси — 18 500 ₽, Ереван — 15 900 ₽.',
    'Время в пути: Стамбул — 3.5 часа, Тбилиси — 3 часа, Ереван — 2.5 часа.',
    'Средняя температура в январе: Стамбул +9 °C, Тбилиси +7 °C, Ереван −2 °C.',
    'Въезд: в Турцию — по загранпаспорту, в Грузию и Армению — по внутреннему паспорту.',
    'Прямые рейсы из Москвы есть в Стамбул и Тбилиси, в Ереван — только с пересадкой.',
    'Хостел в любом из трёх городов стоит около 2 000 ₽ за ночь.',
    'Все три города живут по московскому времени.',
  ],
  objects: ['Стамбул', 'Тбилиси', 'Ереван'],
};

const COURSES: ComparisonContentFixture = {
  id: 'courses',
  topic: 'Форматы курсов английского',
  facts: [
    'Групповой формат стоит 6 900 ₽ в месяц, индивидуальный — 14 500 ₽, интенсив — 9 800 ₽.',
    'В группе занимаются 6 человек, индивидуально — 1, в интенсиве — 4.',
    'Курс длится: группа — 24 недели, индивидуально — 16 недель, интенсив — 8 недель.',
    'Сертификат выдают все три формата.',
    'Группа собирается 2 раза в неделю по 60 минут, интенсив — каждый день по 45 минут, индивидуальные занятия — по договорённости.',
    'Ближайший старт: группа — 12 января 2027, индивидуально — 5 января 2027, интенсив — 19 января 2027.',
    'Пробный урок бесплатный во всех трёх форматах.',
  ],
  objects: ['Группа', 'Индивидуально', 'Интенсив'],
};

export const COMPARISON_CONTENT_FIXTURES: readonly ComparisonContentFixture[] = [
  LAPTOPS,
  TRIPS,
  COURSES,
];

const NUMBER_PATTERN =
  /-?\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:[.,]\d+)?|-?\d+(?:[.,]\d+)?/gu;

/** Numbers as written in prose: `24 000`, `3.5`, `1,24`, `−2`. */
export function numbersIn(source: string): number[] {
  const normalised = source.replace(/[\u2212\u2012\u2013]/gu, '-');
  const matches = normalised.match(NUMBER_PATTERN) ?? [];

  return matches.map((raw) =>
    Number.parseFloat(raw.replace(/[ \u00A0\u202F]/gu, '').replace(',', '.')),
  );
}

/** All distinct numbers of a fixture, in order of first appearance. */
export function fixtureNumbers(fixture: ComparisonContentFixture): number[] {
  return [...new Set(numbersIn(fixture.facts.join(' ')))];
}

function normalise(source: string): string {
  return source.toLowerCase().replace(/ё/gu, 'е').replace(/\s+/gu, ' ').trim();
}

const hasNumber = (allowed: readonly number[], value: number): boolean =>
  allowed.some((entry) => Math.abs(entry - value) < 1e-9);

export interface ContentIssue {
  readonly code: 'schema' | 'invented-number' | 'unknown-object' | 'missing-reference';
  readonly message: string;
}

export interface ParsedContent {
  readonly slots: ComparisonSlots | null;
  readonly issues: ContentIssue[];
}

function describeSchemaIssue(issue: {
  path: readonly PropertyKey[];
  message: string;
}): string {
  return `${issue.path.map(String).join('.') || '$'}: ${issue.message}`;
}

/**
 * Validates a model answer as content, not composition: the schema shape, objects
 * traceable to facts, numbers only from facts, a reference per quantitative criterion.
 */
export function contentIssues(input: unknown, fixture: ComparisonContentFixture): ParsedContent {
  const parsed = comparisonSlotsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      slots: null,
      issues: parsed.error.issues.slice(0, 8).map((issue) => ({
        code: 'schema',
        message: describeSchemaIssue(issue),
      })),
    };
  }

  const slots = parsed.data;
  const issues: ContentIssue[] = [];
  const facts = normalise(fixture.facts.join(' '));
  const allowed = fixtureNumbers(fixture);

  for (const object of slots.objects) {
    const tokens = normalise(object.label)
      .split(' ')
      .filter((token) => token.length >= 3 && !/^\d+$/u.test(token));
    const missing = tokens.filter((token) => !facts.includes(token));
    if (missing.length > 0) {
      issues.push({
        code: 'unknown-object',
        message: `object ${object.label} does not appear in the facts (${missing.join(', ')})`,
      });
    }
  }

  for (const cell of slots.cells) {
    if (typeof cell.value !== 'number') continue;
    if (!hasNumber(allowed, cell.value)) {
      issues.push({
        code: 'invented-number',
        message: `${cell.objectId}/${cell.criterionId}: ${String(cell.value)} is not in the facts`,
      });
    }
  }

  const quantitative = new Set(
    slots.criteria.filter((criterion) => criterion.kind === 'quantitative').map((c) => c.id),
  );

  for (const reference of slots.reference ?? []) {
    if (typeof reference.value === 'number' && !hasNumber(allowed, reference.value)) {
      issues.push({
        code: 'invented-number',
        message: `reference ${reference.criterionId}: ${String(reference.value)} is not in the facts`,
      });
    }
  }

  for (const criterionId of quantitative) {
    if (!(slots.reference ?? []).some((reference) => reference.criterionId === criterionId)) {
      issues.push({
        code: 'missing-reference',
        message: `quantitative criterion ${criterionId} has no reference`,
      });
    }
  }

  return { slots, issues };
}

/** Numbers the model left unused: a report line, not a rejection. */
export function lostNumbers(
  fixture: ComparisonContentFixture,
  slots: ComparisonSlots,
): number[] {
  const used = [
    ...slots.cells.flatMap((cell) => (typeof cell.value === 'number' ? [cell.value] : [])),
    ...(slots.reference ?? []).flatMap((reference) =>
      typeof reference.value === 'number' ? [reference.value] : [],
    ),
  ];

  return fixtureNumbers(fixture).filter((value) => !hasNumber(used, value));
}

function isRankable(criterion: ComparisonCriterion): boolean {
  return (
    (criterion.kind === 'quantitative' ||
      criterion.kind === 'ordinal' ||
      criterion.kind === 'temporal') &&
    criterion.direction !== 'neutral'
  );
}

/**
 * Safe default compositions for frame verification. The model chooses content in
 * C0; choosing the family is V3, so this list is deterministic and local.
 */
export function contentCandidates(slots: ComparisonSlots): ComparisonChoice[] {
  const quantitative = slots.criteria.filter(
    (criterion): criterion is Extract<ComparisonCriterion, { kind: 'quantitative' }> =>
      criterion.kind === 'quantitative',
  );
  const only = slots.criteria.length === 1 ? slots.criteria[0] : undefined;
  const candidates: ComparisonChoice[] = [];

  if (slots.objects.length === 2 && only !== undefined) {
    candidates.push({ view: 'duel' });
  }

  if (only !== undefined && isRankable(only)) {
    candidates.push({
      view: 'ranking',
      valueEncoding: only.kind === 'quantitative' ? 'bar' : 'text',
    });
  }

  const [first, second] = quantitative;
  if (quantitative.length === 2 && first !== undefined && second !== undefined) {
    candidates.push({ view: 'tradeoff', xBy: first.id, yBy: second.id, quadrants: 'none' });
  }

  if (slots.objects.length <= 3) {
    candidates.push({ view: 'table', orientation: 'criteria-rows' });
  }
  candidates.push({ view: 'table', orientation: 'objects-rows' });

  return candidates;
}

export function contentPrompt(fixture: ComparisonContentFixture): {
  system: string;
  user: string;
} {
  const facts = fixture.facts.map((fact, index) => `${String(index + 1)}. ${fact}`).join('\n');

  return {
    system: `Ты собираешь сравнение из фактов о теме. Содержание задаёшь ты: какие объекты
и критерии попали в кадр. Придумывать данные нельзя.

Тема: ${fixture.topic}

Факты:
${facts}

Правила (код отклонит нарушение):
- title — 2–4 слова, ≤ 40 символов; не копируй формулировку темы;
- 2–4 объекта; подпись объекта встречается в фактах, ≤ 24 символов (лучше ≤ 16);
- 1–4 критерия (пятый уже не помещается); подпись критерия ≤ 24 символов, лучше одно-два слова;
  тип выбираешь ты:
  quantitative — нужны unit (≤ 12) и direction higher | lower | neutral;
  ordinal — levels 2–6 и direction;
  categorical — categories 2–8;
  boolean — без дополнительных полей;
  temporal — direction earlier | later | neutral;
- ячейки: ровно по одной на каждую пару объект × критерий, без пропусков;
- значения: quantitative — число, ordinal/categorical — строка из levels/categories,
  boolean — true или false, temporal — ISO-дата;
- числа только из фактов: не считай, не складывай и не округляй; если для пары объектов
  нет числа в фактах — не бери такой критерий;
- reference: по одному на каждый quantitative критерий, либо {criterionId, objectId},
  либо {criterionId, value};
- id — латиница в нижнем регистре, цифры и дефис; title ≤ 40 символов.

Ответ — только JSON:
{"title":"...","objects":[{"id":"...","label":"..."}],"criteria":[{"id":"...","label":"...","kind":"quantitative","unit":"...","direction":"lower"}],"cells":[{"objectId":"...","criterionId":"...","value":0}],"reference":[{"criterionId":"...","objectId":"..."}]}`,
    user: `Собери сравнение по теме «${fixture.topic}».`,
  };
}

export interface ContentSample {
  readonly fixture: string;
  readonly slots: ComparisonSlots | null;
  readonly valid: boolean;
  readonly issues: string[];
  /** Why earlier attempts of the same sample were rejected. */
  readonly rejections: string[];
  readonly retries: number;
}

export interface ContentSummary {
  readonly runs: number;
  readonly valid: number;
  readonly invalid: number;
  readonly retries: number;
  readonly costUsd: number;
  readonly budgetExceeded: boolean;
}

export function summarizeContent(
  samples: readonly ContentSample[],
  costUsd: number,
  budgetExceeded: boolean,
): ContentSummary {
  const valid = samples.filter((sample) => sample.valid && sample.slots !== null);

  return {
    runs: samples.length,
    valid: valid.length,
    invalid: samples.length - valid.length,
    retries: samples.reduce((total, sample) => total + sample.retries, 0),
    costUsd,
    budgetExceeded,
  };
}
