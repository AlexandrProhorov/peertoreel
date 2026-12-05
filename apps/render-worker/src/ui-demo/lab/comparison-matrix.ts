import {
  COMPARISON_ORIENTATIONS,
  comparisonContract,
  composeComparison,
  validateComparisonComposition,
  type ComparisonComposition,
  type ComparisonSlots,
} from '../scene-kit/relations/comparison.js';
import { treeIssues, treeNodeSchema, type TreeNode } from '../scene-kit/tree/schema.js';
import { SCENE_FPS } from '../../video-target.js';

/**
 * Exhaustive deterministic matrix for comparison: every valid view against
 * content shapes with different kinds, sizes, directions and references.
 * Invalid combinations are recorded with their reasons, not rendered.
 */

interface Fixture {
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

const THREE_QUANT: ComparisonSlots = {
  title: 'Три числа',
  objects: [
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
    { id: 'storage', label: 'Хранение', kind: 'quantitative', unit: 'ГБ', direction: 'higher' },
  ],
  cells: [
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
    { objectId: 'base', criterionId: 'features', value: 10 },
    { objectId: 'pro', criterionId: 'features', value: 50 },
    { objectId: 'base', criterionId: 'storage', value: 5 },
    { objectId: 'pro', criterionId: 'storage', value: 100 },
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
  reference: [{ criterionId: 'price', value: 490 }],
};

const LEVELS: ComparisonSlots = {
  title: 'Уровни',
  objects: [
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
    { id: 'team', label: 'Team' },
  ],
  criteria: [
    {
      id: 'level',
      label: 'Уровень',
      kind: 'ordinal',
      direction: 'higher',
      levels: ['низкий', 'средний', 'высокий'],
    },
  ],
  cells: [
    { objectId: 'base', criterionId: 'level', value: 'низкий' },
    { objectId: 'pro', criterionId: 'level', value: 'высокий' },
    { objectId: 'team', criterionId: 'level', value: 'средний' },
  ],
};

const DATES: ComparisonSlots = {
  title: 'Срок',
  objects: [
    { id: 'now', label: 'Сейчас' },
    { id: 'later', label: 'После' },
  ],
  criteria: [{ id: 'date', label: 'Дата', kind: 'temporal', direction: 'later' }],
  cells: [
    { objectId: 'now', criterionId: 'date', value: '2026-11-01' },
    { objectId: 'later', criterionId: 'date', value: '2026-11-11' },
  ],
  reference: [{ criterionId: 'date', objectId: 'now' }],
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

const SIZES: ComparisonSlots = {
  title: 'Три объекта',
  objects: [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'support', label: 'Поддержка', kind: 'categorical', categories: ['e-mail', '24/7'] },
  ],
  cells: [
    { objectId: 'a', criterionId: 'price', value: 100 },
    { objectId: 'b', criterionId: 'price', value: 200 },
    { objectId: 'c', criterionId: 'price', value: 300 },
    { objectId: 'a', criterionId: 'support', value: 'e-mail' },
    { objectId: 'b', criterionId: 'support', value: '24/7' },
    { objectId: 'c', criterionId: 'support', value: '24/7' },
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

const SIX: ComparisonSlots = {
  title: 'Шесть тарифов',
  objects: [
    { id: 'a', label: 'Старт' },
    { id: 'b', label: 'Базовый' },
    { id: 'c', label: 'Pro' },
    { id: 'd', label: 'Team' },
    { id: 'e', label: 'Бизнес' },
    { id: 'f', label: 'Максимум' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
  ],
  cells: [
    { objectId: 'a', criterionId: 'price', value: 0 },
    { objectId: 'b', criterionId: 'price', value: 490 },
    { objectId: 'c', criterionId: 'price', value: 990 },
    { objectId: 'd', criterionId: 'price', value: 1990 },
    { objectId: 'e', criterionId: 'price', value: 3990 },
    { objectId: 'f', criterionId: 'price', value: 7990 },
    { objectId: 'a', criterionId: 'features', value: 3 },
    { objectId: 'b', criterionId: 'features', value: 10 },
    { objectId: 'c', criterionId: 'features', value: 50 },
    { objectId: 'd', criterionId: 'features', value: 100 },
    { objectId: 'e', criterionId: 'features', value: 200 },
    { objectId: 'f', criterionId: 'features', value: 400 },
  ],
  reference: [{ criterionId: 'price', objectId: 'b' }],
};

const LONG: ComparisonSlots = {
  title: 'Форматы курсов',
  objects: [
    { id: 'group', label: 'Групповой формат' },
    { id: 'solo', label: 'Индивидуальный формат' },
    { id: 'intense', label: 'Интенсив' },
  ],
  criteria: [
    {
      id: 'price',
      label: 'Стоимость в месяц',
      kind: 'quantitative',
      unit: '₽',
      direction: 'lower',
    },
    {
      id: 'passport',
      label: 'Документ для въезда',
      kind: 'categorical',
      categories: ['внутренний паспорт', 'загранпаспорт'],
    },
  ],
  cells: [
    { objectId: 'group', criterionId: 'price', value: 6900 },
    { objectId: 'solo', criterionId: 'price', value: 14500 },
    { objectId: 'intense', criterionId: 'price', value: 9800 },
    { objectId: 'group', criterionId: 'passport', value: 'внутренний паспорт' },
    { objectId: 'solo', criterionId: 'passport', value: 'внутренний паспорт' },
    { objectId: 'intense', criterionId: 'passport', value: 'загранпаспорт' },
  ],
  reference: [{ criterionId: 'price', objectId: 'group' }],
};

const FIXTURES: readonly Fixture[] = [
  { id: 'mixed', slots: MIXED },
  { id: 'three-quant', slots: THREE_QUANT },
  { id: 'prices', slots: PRICES },
  { id: 'levels', slots: LEVELS },
  { id: 'dates', slots: DATES },
  { id: 'flags', slots: FLAGS },
  { id: 'sizes', slots: SIZES },
  { id: 'tradeoff', slots: TRADEOFF },
  { id: 'six', slots: SIX },
  { id: 'long', slots: LONG },
];

export interface MatrixCase {
  readonly index: number;
  readonly fixture: string;
  readonly composition: ComparisonComposition;
  readonly key: string;
  readonly tree: TreeNode;
  readonly issues: string[];
  stillFrame: number | null;
}

export interface MatrixInvalid {
  readonly fixture: string;
  readonly key: string;
  readonly reasons: string[];
}

export interface Matrix {
  readonly cases: MatrixCase[];
  readonly invalid: MatrixInvalid[];
  readonly scenes: Array<Record<string, unknown>>;
  readonly stills: number[];
}

const DURATION_SEC = 2;
export const MATRIX_SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

function compositionKey(input: Partial<ComparisonComposition>): string {
  return [
    input.view ?? 'table',
    input.orientation ?? 'objects-rows',
    input.valueEncoding ?? 'text',
    input.rankBy ?? '',
    input.xBy ?? '',
    input.yBy ?? '',
    input.quadrants ?? 'none',
  ].join('/');
}

function candidates(slots: ComparisonSlots): Partial<ComparisonComposition>[] {
  const list: Partial<ComparisonComposition>[] = [];

  for (const orientation of COMPARISON_ORIENTATIONS) {
    for (const valueEncoding of ['text', 'bar'] as const) {
      list.push({ view: 'table', orientation, valueEncoding });
    }
  }
  for (const view of ['duel', 'pairwise'] as const) {
    for (const valueEncoding of ['text', 'bar'] as const) {
      list.push({ view, valueEncoding });
    }
  }
  for (const criterion of slots.criteria) {
    if (criterion.kind === 'categorical' || criterion.kind === 'boolean') continue;
    if (criterion.direction === 'neutral') continue;
    for (const valueEncoding of ['text', 'bar'] as const) {
      list.push({ view: 'ranking', rankBy: criterion.id, valueEncoding });
    }
  }
  const quantitative = slots.criteria.filter((criterion) => criterion.kind === 'quantitative');
  for (const x of quantitative) {
    for (const y of quantitative) {
      if (x.id === y.id) continue;
      for (const quadrants of ['none', 'mid'] as const) {
        list.push({ view: 'tradeoff', xBy: x.id, yBy: y.id, quadrants });
      }
    }
  }

  const seen = new Set<string>();
  return list.filter((entry) => {
    const key = compositionKey(entry);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function buildComparisonMatrix(): Matrix {
  const cases: MatrixCase[] = [];
  const invalid: MatrixInvalid[] = [];

  for (const fixture of FIXTURES) {
    for (const candidate of candidates(fixture.slots)) {
      const key = compositionKey(candidate);
      const problems = validateComparisonComposition(fixture.slots, candidate);

      if (problems.length > 0) {
        invalid.push({
          fixture: fixture.id,
          key,
          reasons: problems.map((issue) => `${issue.code}: ${issue.message}`),
        });
        continue;
      }

      try {
        const built = composeComparison(fixture.slots, candidate);
        const issues = [...treeIssues(built.tree), ...comparisonContract(built.tree)];
        if (!treeNodeSchema.safeParse(built.tree).success) {
          issues.push('tree does not match the schema');
        }

        cases.push({
          index: cases.length,
          fixture: fixture.id,
          composition: built.composition,
          key,
          tree: built.tree,
          issues,
          stillFrame: null,
        });
      } catch (error: unknown) {
        invalid.push({
          fixture: fixture.id,
          key,
          reasons: [error instanceof Error ? error.message : String(error)],
        });
      }
    }
  }

  const markStill = (fixture: string, composition: Partial<ComparisonComposition>): void => {
    const key = compositionKey(composition);
    const entry = cases.find((candidate) => candidate.fixture === fixture && candidate.key === key);
    if (entry !== undefined) {
      entry.stillFrame = entry.index * MATRIX_SCENE_FRAMES + Math.round(MATRIX_SCENE_FRAMES * 0.75);
    }
  };

  markStill('mixed', { view: 'table', orientation: 'criteria-rows', valueEncoding: 'text' });
  markStill('mixed', { view: 'table', orientation: 'criteria-rows', valueEncoding: 'bar' });
  markStill('prices', { view: 'ranking', rankBy: 'price', valueEncoding: 'bar' });
  markStill('dates', { view: 'table', orientation: 'objects-rows', valueEncoding: 'text' });
  markStill('flags', { view: 'table', orientation: 'objects-rows', valueEncoding: 'text' });
  markStill('tradeoff', {
    view: 'tradeoff',
    xBy: 'price',
    yBy: 'features',
    quadrants: 'mid',
  });
  markStill('three-quant', {
    view: 'tradeoff',
    xBy: 'price',
    yBy: 'storage',
    quadrants: 'mid',
  });
  markStill('levels', { view: 'ranking', rankBy: 'level', valueEncoding: 'text' });
  markStill('six', {
    view: 'tradeoff',
    xBy: 'price',
    yBy: 'features',
    quadrants: 'mid',
  });
  markStill('long', { view: 'table', orientation: 'criteria-rows', valueEncoding: 'text' });

  const scenes = cases.map((entry) => ({
    id: `c-${String(entry.index)}`,
    device: 'tree',
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${entry.fixture}/${entry.key}`,
    themeId: 'studio-dark',
    tree: entry.tree,
  }));

  return {
    cases,
    invalid,
    scenes,
    stills: cases
      .map((entry) => entry.stillFrame)
      .filter((frame): frame is number => frame !== null),
  };
}
