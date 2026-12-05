import { z } from 'zod';
import {
  COMPARISON_ORIENTATIONS,
  COMPARISON_VIEWS,
  comparisonContract,
  composeComparison,
  validateComparisonComposition,
  type ComparisonSlots,
} from '../scene-kit/relations/comparison.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';

/** A model-facing comparison experiment: fixed content, composition only. */

export interface ComparisonFixture {
  readonly id: string;
  readonly slots: ComparisonSlots;
}

const MIXED: ComparisonSlots = {
  title: 'Тарифы',
  objects: [
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
    { id: 'support', label: 'Поддержка', kind: 'categorical', categories: ['e-mail', '24/7'] },
    { id: 'manager', label: 'Менеджер', kind: 'boolean' },
  ],
  cells: [
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
    { objectId: 'base', criterionId: 'features', value: 10 },
    { objectId: 'pro', criterionId: 'features', value: 50 },
    { objectId: 'base', criterionId: 'support', value: 'e-mail' },
    { objectId: 'pro', criterionId: 'support', value: '24/7' },
    { objectId: 'base', criterionId: 'manager', value: false },
    { objectId: 'pro', criterionId: 'manager', value: true },
  ],
  reference: [{ criterionId: 'price', objectId: 'base' }],
};

const PRICES: ComparisonSlots = {
  title: 'Цены',
  objects: [
    { id: 'start', label: 'Старт' },
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
    { id: 'team', label: 'Team' },
  ],
  criteria: [{ id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' }],
  cells: [
    { objectId: 'start', criterionId: 'price', value: 0 },
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
    { objectId: 'team', criterionId: 'price', value: 1990 },
  ],
};

const TRADEOFF: ComparisonSlots = {
  title: 'Цена и функции',
  objects: [
    { id: 'start', label: 'Старт' },
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
    { id: 'team', label: 'Team' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
  ],
  cells: [
    { objectId: 'start', criterionId: 'price', value: 0 },
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
    { objectId: 'team', criterionId: 'price', value: 1990 },
    { objectId: 'start', criterionId: 'features', value: 3 },
    { objectId: 'base', criterionId: 'features', value: 10 },
    { objectId: 'pro', criterionId: 'features', value: 50 },
    { objectId: 'team', criterionId: 'features', value: 100 },
  ],
};

const FLAGS: ComparisonSlots = {
  title: 'Флаги',
  objects: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
  ],
  criteria: [{ id: 'flag', label: 'Флаг', kind: 'boolean' }],
  cells: [
    { objectId: 'a', criterionId: 'flag', value: true },
    { objectId: 'b', criterionId: 'flag', value: false },
  ],
};

export const COMPARISON_FIXTURES: readonly ComparisonFixture[] = [
  { id: 'mixed', slots: MIXED },
  { id: 'prices', slots: PRICES },
  { id: 'tradeoff', slots: TRADEOFF },
  { id: 'flags', slots: FLAGS },
];

const absent = (value: unknown): unknown =>
  value === null || value === '' ? undefined : value;

const optionalId = z.preprocess(
  absent,
  z.string().min(1).max(24).optional(),
);

export const comparisonChoiceSchema = z.object({
  view: z.enum(COMPARISON_VIEWS),
  // Models often fill unused fields with null or "". Treat that as absent.
  orientation: z.preprocess(absent, z.enum(COMPARISON_ORIENTATIONS).optional()),
  valueEncoding: z.preprocess(absent, z.enum(['text', 'bar']).optional()),
  rankBy: optionalId,
  xBy: optionalId,
  yBy: optionalId,
  quadrants: z.preprocess(absent, z.enum(['none', 'mid']).optional()),
});

export type ComparisonChoice = z.infer<typeof comparisonChoiceSchema>;

export function comparisonKey(choice: ComparisonChoice): string {
  return [
    choice.view,
    choice.orientation ?? 'objects-rows',
    choice.valueEncoding ?? 'text',
    choice.rankBy ?? '',
    choice.xBy ?? '',
    choice.yBy ?? '',
    choice.quadrants ?? 'none',
  ].join('/');
}

export function experimentIssues(
  choice: ComparisonChoice,
  slots: ComparisonSlots,
): string[] {
  return validateComparisonComposition(slots, choice).map(
    (issue) => `${issue.code}: ${issue.message}`,
  );
}

export interface BuiltExperimentFrame {
  readonly tree: TreeNode;
  readonly issues: string[];
}

export function buildFrame(
  choice: ComparisonChoice,
  slots: ComparisonSlots,
): BuiltExperimentFrame {
  const built = composeComparison(slots, choice);
  const issues = [...treeIssues(built.tree), ...comparisonContract(built.tree)];

  return { tree: built.tree, issues };
}

const AXIS_MENU = `- view: ${COMPARISON_VIEWS.join(' | ')}
- orientation: ${COMPARISON_ORIENTATIONS.join(' | ')} (только table)
- valueEncoding: text | bar (bar только для quantitative)
- rankBy: id критерия (ranking)
- xBy / yBy: id количественных критериев (tradeoff)
- quadrants: none | mid (tradeoff)`;

export function buildPrompt(fixture: ComparisonFixture): { system: string; user: string } {
  return {
    system: `Ты выбираешь композицию для сравнения. Содержание фиксировано:
объекты, критерии, ячейки и reference менять нельзя. Ты выбираешь только представление.

Содержание:
${JSON.stringify(fixture.slots, null, 2)}

Меню:
${AXIS_MENU}

Ограничения (код отклонит невалидную комбинацию):
- duel и pairwise — ровно 2 объекта × 1 критерий;
- table — любые N×M;
- ranking — критерий должен иметь direction (quantitative/ordinal/temporal); bar — только quantitative;
- tradeoff — два количественных критерия; при >2 количественных нужны xBy и yBy;
- bar — только quantitative; ordinal/categorical/boolean остаются текстом.

Выбери одну композицию, которая лучше всего показывает ЭТО содержание.

Не пиши null и пустые строки: неиспользуемые поля просто опускай.

Ответ — только JSON:
{"view": "...", "orientation": "...", "valueEncoding": "...", "rankBy": "...", "xBy": "...", "yBy": "...", "quadrants": "..."}`,
    user: `Выбери композицию для сравнения «${fixture.slots.title ?? fixture.id}».`,
  };
}

export interface ComparisonSample {
  readonly fixture: string;
  readonly choice: ComparisonChoice | null;
  readonly valid: boolean;
  readonly issues: string[];
  readonly retries: number;
}

export interface ComparisonSummary {
  readonly runs: number;
  readonly valid: number;
  readonly invalid: number;
  readonly retries: number;
  readonly unique: number;
  readonly frequency: Record<string, number>;
  readonly views: Record<string, number>;
  readonly encodings: Record<string, number>;
  readonly costUsd: number;
  readonly budgetExceeded: boolean;
}

export function summarize(
  samples: readonly ComparisonSample[],
  costUsd: number,
  budgetExceeded: boolean,
): ComparisonSummary {
  const valid = samples.filter(
    (sample): sample is ComparisonSample & { choice: ComparisonChoice } =>
      sample.valid && sample.choice !== null,
  );
  const frequency: Record<string, number> = {};
  const views: Record<string, number> = {};
  const encodings: Record<string, number> = {};

  for (const sample of valid) {
    const key = comparisonKey(sample.choice);
    frequency[key] = (frequency[key] ?? 0) + 1;
    views[sample.choice.view] = (views[sample.choice.view] ?? 0) + 1;
    const encoding = sample.choice.valueEncoding ?? 'text';
    encodings[encoding] = (encodings[encoding] ?? 0) + 1;
  }

  return {
    runs: samples.length,
    valid: valid.length,
    invalid: samples.length - valid.length,
    retries: samples.reduce((total, sample) => total + sample.retries, 0),
    unique: Object.keys(frequency).length,
    frequency,
    views,
    encodings,
    costUsd,
    budgetExceeded,
  };
}
