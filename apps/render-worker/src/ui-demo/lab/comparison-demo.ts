import {
  comparisonContract,
  composeComparison,
  type ComparisonComposition,
  type ComparisonSlots,
} from '../scene-kit/relations/comparison.js';
import type { ComparisonPresetId } from '../scene-kit/relations/style.js';
import type { FrameAnchor } from '../scene-kit/tree/anchor.js';
import { treeIssues, treeNodeSchema, type TreeNode } from '../scene-kit/tree/schema.js';

/**
 * Level 1 comparison demo: the four MVP readings built by the relation itself.
 * Not a capability probe — this is the production composer on real fixtures.
 */

export const COMPARISON_TARIFFS: ComparisonSlots = {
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

/** Three columns stay readable in `objects-rows`: label + three value columns. */
const TABLE_THREE: ComparisonSlots = {
  title: COMPARISON_TARIFFS.title,
  objects: COMPARISON_TARIFFS.objects,
  criteria: COMPARISON_TARIFFS.criteria.slice(0, 3),
  cells: COMPARISON_TARIFFS.cells.filter((cell) =>
    ['price', 'features', 'support'].includes(cell.criterionId),
  ),
  reference: COMPARISON_TARIFFS.reference,
};

const PRICE: ComparisonSlots = {
  title: 'Сравнение цен',
  objects: [
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [{ id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' }],
  cells: [
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
  ],
  reference: [{ criterionId: 'price', objectId: 'base' }],
};

const SUPPORT: ComparisonSlots = {
  title: 'Каналы',
  objects: [
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [
    { id: 'support', label: 'Поддержка', kind: 'categorical', categories: ['e-mail', '24/7'] },
  ],
  cells: [
    { objectId: 'base', criterionId: 'support', value: 'e-mail' },
    { objectId: 'pro', criterionId: 'support', value: '24/7' },
  ],
};

const PRICES: ComparisonSlots = {
  title: 'Рейтинг',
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

const LEVELS: ComparisonSlots = {
  title: 'Рейтинг уровней',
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

export interface ComparisonDemoCase {
  readonly id: string;
  readonly label: string;
  readonly view: ComparisonComposition['view'];
  readonly anchor: FrameAnchor;
  readonly slots: ComparisonSlots;
  readonly tree: TreeNode;
  readonly issues: string[];
}

const CASES: ReadonlyArray<{
  id: string;
  label: string;
  anchor: FrameAnchor;
  slots: ComparisonSlots;
  composition: Partial<ComparisonComposition>;
}> = [
  {
    id: 'table',
    label: 'таблица по объектам',
    anchor: 'top',
    slots: TABLE_THREE,
    composition: { view: 'table', orientation: 'objects-rows' },
  },
  {
    id: 'table-transposed',
    label: 'таблица по критериям',
    anchor: 'middle',
    slots: COMPARISON_TARIFFS,
    composition: { view: 'table', orientation: 'criteria-rows' },
  },
  {
    id: 'bars',
    label: 'таблица с барами',
    anchor: 'bottom',
    slots: COMPARISON_TARIFFS,
    composition: { view: 'table', orientation: 'criteria-rows', valueEncoding: 'bar' },
  },
  {
    id: 'duel',
    label: 'дуэль',
    anchor: 'middle',
    slots: PRICE,
    composition: { view: 'duel' },
  },
  {
    id: 'pairwise',
    label: 'парное',
    anchor: 'top',
    slots: SUPPORT,
    composition: { view: 'pairwise' },
  },
  {
    id: 'ranking',
    label: 'рейтинг 4×1',
    anchor: 'middle',
    slots: PRICES,
    composition: { view: 'ranking' },
  },
  {
    id: 'bars-ranking',
    label: 'рейтинг с барами',
    anchor: 'bottom',
    slots: PRICES,
    composition: { view: 'ranking', valueEncoding: 'bar' },
  },
  {
    id: 'ranking-ordinal',
    label: 'рейтинг ordinal',
    anchor: 'top',
    slots: LEVELS,
    composition: { view: 'ranking' },
  },
  {
    id: 'temporal',
    label: 'temporal delta',
    anchor: 'middle',
    slots: DATES,
    composition: { view: 'table' },
  },
  {
    id: 'tradeoff',
    label: 'карта компромисса',
    anchor: 'bottom',
    slots: TRADEOFF,
    composition: { view: 'tradeoff', quadrants: 'mid' },
  },
];

export function buildComparisonDemo(preset: ComparisonPresetId = 'plate'): ComparisonDemoCase[] {
  return CASES.map((entry) => {
    const { tree } = composeComparison(entry.slots, entry.composition, preset);
    const issues = [...treeIssues(tree), ...comparisonContract(tree)];

    if (!treeNodeSchema.safeParse(tree).success) {
      issues.push('tree does not match the schema');
    }

    return {
      id: entry.id,
      label: entry.label,
      view: entry.composition.view ?? 'table',
      anchor: entry.anchor,
      slots: entry.slots,
      tree,
      issues,
    };
  });
}
