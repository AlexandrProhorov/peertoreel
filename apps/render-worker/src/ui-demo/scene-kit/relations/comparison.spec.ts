import { describe, expect, it } from 'vitest';
import { treeIssues, type TreeBar, type TreePlot, type TreeNode } from '../tree/schema.js';
import {
  comparisonContract,
  comparisonSlotsSchema,
  composeComparison,
  validateComparisonComposition,
  type ComparisonSlots,
} from './comparison.js';

const tariffs: ComparisonSlots = {
  title: 'Тарифы',
  objects: [
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
    { id: 'support', label: 'Поддержка', kind: 'categorical', categories: ['e-mail', '24/7'] },
    { id: 'storage', label: 'Хранение', kind: 'quantitative', unit: 'ГБ', direction: 'higher' },
  ],
  cells: [
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
    { objectId: 'base', criterionId: 'features', value: 10 },
    { objectId: 'pro', criterionId: 'features', value: 50 },
    { objectId: 'base', criterionId: 'support', value: 'e-mail' },
    { objectId: 'pro', criterionId: 'support', value: '24/7' },
    { objectId: 'base', criterionId: 'storage', value: 5 },
    { objectId: 'pro', criterionId: 'storage', value: 100 },
  ],
  reference: [{ criterionId: 'price', objectId: 'base' }],
};

const threeCriteria: ComparisonSlots = {
  ...tariffs,
  criteria: tariffs.criteria.slice(0, 3),
  cells: tariffs.cells.filter((cell) => ['price', 'features', 'support'].includes(cell.criterionId)),
};

const prices: ComparisonSlots = {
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

const support: ComparisonSlots = {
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

const rating: ComparisonSlots = {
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

const dates: ComparisonSlots = {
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

function walk(node: TreeNode, visit: (node: TreeNode) => void): void {
  visit(node);
  if ('children' in node) {
    for (const child of node.children) walk(child, visit);
  }
}

function texts(tree: TreeNode): string[] {
  const found: string[] = [];
  walk(tree, (node) => {
    if (node.type === 'text' || node.type === 'badge') found.push(node.value);
  });
  return found;
}

function bars(tree: TreeNode): TreeBar[] {
  const found: TreeBar[] = [];
  walk(tree, (node) => {
    if (node.type === 'bar') found.push(node);
  });
  return found;
}

function plots(tree: TreeNode): TreePlot[] {
  const found: TreePlot[] = [];
  walk(tree, (node) => {
    if (node.type === 'plot') found.push(node);
  });
  return found;
}

describe('comparison data model', () => {
  it('accepts a complete N×M matrix with typed criteria', () => {
    expect(comparisonSlotsSchema.safeParse(tariffs).success).toBe(true);
  });

  it('rejects a missing cell', () => {
    const broken = { ...tariffs, cells: tariffs.cells.slice(1) };
    expect(comparisonSlotsSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects a value that does not match the criterion kind', () => {
    const broken = {
      ...tariffs,
      cells: tariffs.cells.map((cell) =>
        cell.criterionId === 'price' && cell.objectId === 'base'
          ? { ...cell, value: '490 ₽' }
          : cell,
      ),
    };
    expect(comparisonSlotsSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects an undeclared category', () => {
    const broken = {
      ...support,
      cells: support.cells.map((cell) =>
        cell.objectId === 'base' ? { ...cell, value: 'чат' } : cell,
      ),
    };
    expect(comparisonSlotsSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects a reference on a boolean criterion', () => {
    const flags: ComparisonSlots = {
      objects: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      criteria: [{ id: 'flag', label: 'Флаг', kind: 'boolean' }],
      cells: [
        { objectId: 'a', criterionId: 'flag', value: true },
        { objectId: 'b', criterionId: 'flag', value: false },
      ],
      reference: [{ criterionId: 'flag', objectId: 'a' }],
    };
    expect(comparisonSlotsSchema.safeParse(flags).success).toBe(false);
  });
});

describe('comparison compositions', () => {
  it('builds a table in both orientations', () => {
    for (const orientation of ['objects-rows', 'criteria-rows'] as const) {
      const { tree } = composeComparison(threeCriteria, { view: 'table', orientation });

      expect(treeIssues(tree), orientation).toEqual([]);
      expect(comparisonContract(tree), orientation).toEqual([]);
    }
  });

  it('builds a duel and a pairwise relation', () => {
    const price: ComparisonSlots = {
      objects: prices.objects.slice(0, 2),
      criteria: prices.criteria,
      cells: prices.cells.slice(0, 2),
    };

    const duel = composeComparison(price, { view: 'duel' }).tree;
    expect(comparisonContract(duel)).toEqual([]);

    const pairwise = composeComparison(support, { view: 'pairwise' }).tree;
    expect(comparisonContract(pairwise)).toEqual([]);
    expect(texts(pairwise)).toContain('≠');
  });

  it('ranks by a quantitative criterion and respects direction', () => {
    const normalized = (values: readonly string[]): string[] =>
      values.map((value) => value.replace(/\s/gu, ' '));

    const lower = composeComparison(prices, { view: 'ranking' }).tree;
    const lowerTexts = normalized(texts(lower));
    expect(lowerTexts.indexOf('0 ₽')).toBeLessThan(lowerTexts.indexOf('1 990 ₽'));

    const higherData: ComparisonSlots = {
      ...prices,
      criteria: [{ id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'higher' }],
    };
    const higher = composeComparison(higherData, { view: 'ranking' }).tree;
    const higherTexts = normalized(texts(higher));
    expect(higherTexts.indexOf('1 990 ₽')).toBeLessThan(higherTexts.indexOf('0 ₽'));
  });

  it('ranks ordinal levels and keeps ties', () => {
    const tied: ComparisonSlots = {
      ...rating,
      objects: [...rating.objects, { id: 'max', label: 'Max' }],
      cells: [...rating.cells, { objectId: 'max', criterionId: 'level', value: 'высокий' }],
    };
    const tree = composeComparison(tied, { view: 'ranking' }).tree;
    const badges = texts(tree).filter((value) => /^\d+$/u.test(value));

    expect(badges).toEqual(['1', '1', '3', '4']);
  });

  it('renders a quantitative text delta against the reference', () => {
    const tree = composeComparison(tariffs, { view: 'table', orientation: 'criteria-rows' }).tree;
    expect(texts(tree).some((value) => value.startsWith('+500'))).toBe(true);
  });

  it('renders a temporal delta in days', () => {
    const tree = composeComparison(dates, { view: 'table' }).tree;
    expect(texts(tree).some((value) => value.includes('10') && value.includes('дн.'))).toBe(true);
  });

  it('encodes quantitative cells as bars on a shared scale', () => {
    const tree = composeComparison(tariffs, {
      view: 'table',
      orientation: 'criteria-rows',
      valueEncoding: 'bar',
    }).tree;
    const found = bars(tree);

    expect(comparisonContract(tree)).toEqual([]);
    expect(found).toHaveLength(6);
    expect(found.map((entry) => entry.ratio)).toEqual([0, 1, 0, 1, 0, 1]);
    expect(found[0]?.referenceRatio).toBe(0);
    expect(found[1]?.referenceRatio).toBe(0);
    expect(found[2]?.referenceRatio).toBeUndefined();
  });

  it('ranks with proportional bars', () => {
    const tree = composeComparison(prices, { view: 'ranking', valueEncoding: 'bar' }).tree;
    const found = bars(tree);

    expect(found).toHaveLength(4);
    expect(found[0]?.ratio).toBe(0);
    expect(found[3]?.ratio).toBe(1);
  });

  it('builds a trade-off map with two axes and quadrants', () => {
    const tree = composeComparison(tariffs, {
      view: 'tradeoff',
      xBy: 'price',
      yBy: 'features',
      quadrants: 'mid',
    }).tree;
    const found = plots(tree);

    expect(found).toHaveLength(1);
    expect(found[0]?.points).toHaveLength(2);
    expect(found[0]?.x).toMatchObject({ label: 'Цена', min: 490, max: 990 });
    expect(found[0]?.y).toMatchObject({ label: 'Функции', min: 10, max: 50 });
    expect(found[0]?.quadrants).toEqual({ x: 0.5, y: 0.5 });
    expect(comparisonContract(tree)).toEqual([]);
  });

  it('draws bars in a duel and marks the reference', () => {
    const price: ComparisonSlots = {
      objects: prices.objects.slice(0, 2),
      criteria: prices.criteria,
      cells: prices.cells.slice(0, 2),
      reference: [{ criterionId: 'price', objectId: 'start' }],
    };
    const tree = composeComparison(price, { view: 'duel', valueEncoding: 'bar' }).tree;
    const found = bars(tree);

    expect(found.map((entry) => entry.ratio)).toEqual([0, 1]);
    expect(found.every((entry) => entry.referenceRatio === 0)).toBe(true);
  });
});

describe('comparison validation', () => {
  it('rejects duel or pairwise without 2×1', () => {
    expect(validateComparisonComposition(tariffs, { view: 'duel', orientation: 'objects-rows' })).toContainEqual({
      code: 'capacity',
      message: 'a duel needs exactly 2 objects × 1 criterion',
    });
  });

  it('rejects ranking without a basis', () => {
    expect(
      validateComparisonComposition(support, { view: 'ranking', orientation: 'objects-rows' }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'criterion support cannot be ranked: kind categorical',
    });
  });

  it('requires rankBy when there is more than one criterion', () => {
    expect(
      validateComparisonComposition(tariffs, { view: 'ranking', orientation: 'objects-rows' }),
    ).toContainEqual({
      code: 'missing',
      message: 'ranking needs rankBy when there is more than one criterion',
    });
    expect(
      validateComparisonComposition(tariffs, {
        view: 'ranking',
        orientation: 'objects-rows',
        rankBy: 'features',
      }),
    ).toEqual([]);
  });

  it('rejects bar encoding without a quantitative criterion', () => {
    expect(
      validateComparisonComposition(support, { view: 'table', valueEncoding: 'bar' }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'bar encoding needs at least one quantitative criterion',
    });
  });

  it('requires explicit axes for three quantitative criteria', () => {
    expect(
      validateComparisonComposition(tariffs, { view: 'tradeoff' }),
    ).toContainEqual({
      code: 'missing',
      message: 'tradeoff needs xBy and yBy when there are more than two quantitative criteria',
    });
  });

  it('rejects non-quantitative or duplicate trade-off axes', () => {
    expect(
      validateComparisonComposition(tariffs, {
        view: 'tradeoff',
        xBy: 'price',
        yBy: 'support',
      }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'tradeoff yBy needs a quantitative criterion',
    });

    expect(
      validateComparisonComposition(tariffs, {
        view: 'tradeoff',
        xBy: 'price',
        yBy: 'price',
      }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'tradeoff axes must be different criteria',
    });
  });

  it('rejects a trade-off without two quantitative criteria', () => {
    expect(
      validateComparisonComposition(support, { view: 'tradeoff' }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'a trade-off map needs two quantitative criteria',
    });
  });

  it('rejects bars for an ordinal ranking', () => {
    expect(
      validateComparisonComposition(rating, { view: 'ranking', valueEncoding: 'bar' }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'bars need a quantitative ranking basis',
    });
  });

  it('is deterministic for the same slots and composition', () => {
    expect(composeComparison(tariffs, { view: 'table', orientation: 'criteria-rows' })).toEqual(
      composeComparison(tariffs, { view: 'table', orientation: 'criteria-rows' }),
    );
  });
});

describe('comparison capacity', () => {
  const six: ComparisonSlots = {
    title: 'Шесть',
    objects: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
      { id: 'd', label: 'D' },
      { id: 'e', label: 'E' },
      { id: 'f', label: 'F' },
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
  };

  it('rejects a table with more than three value columns', () => {
    expect(
      validateComparisonComposition(tariffs, { view: 'table', orientation: 'objects-rows' }),
    ).toContainEqual({
      code: 'capacity',
      message:
        'table supports at most 3 value columns, got 4; switch orientation or drop a criterion',
    });
    expect(
      validateComparisonComposition(tariffs, { view: 'table', orientation: 'criteria-rows' }),
    ).toEqual([]);
  });

  it('rejects a ranking longer than four rows', () => {
    expect(validateComparisonComposition(six, { view: 'ranking', rankBy: 'price' })).toContainEqual({
      code: 'capacity',
      message: 'ranking supports at most 4 objects, got 6',
    });
  });

  it('allows six trade-off points', () => {
    const built = composeComparison(six, { view: 'tradeoff', xBy: 'price', yBy: 'features' });
    const found = plots(built.tree);

    expect(found).toHaveLength(1);
    expect(found[0]?.points).toHaveLength(6);
    expect(comparisonContract(built.tree)).toEqual([]);
  });

  it('gives long values room for three lines', () => {
    const long: ComparisonSlots = {
      ...prices,
      objects: [
        { id: 'group', label: 'Групповой формат' },
        { id: 'solo', label: 'Индивидуальный формат' },
        { id: 'team', label: 'Team' },
      ],
      criteria: [
        {
          id: 'passport',
          label: 'Документ',
          kind: 'categorical',
          categories: ['внутренний паспорт', 'загранпаспорт'],
        },
      ],
      cells: [
        { objectId: 'group', criterionId: 'passport', value: 'внутренний паспорт' },
        { objectId: 'solo', criterionId: 'passport', value: 'внутренний паспорт' },
        { objectId: 'team', criterionId: 'passport', value: 'загранпаспорт' },
      ],
      reference: [],
    };

    const tree = composeComparison(long, { view: 'table', orientation: 'criteria-rows' }).tree;
    const limited: number[] = [];
    walk(tree, (node) => {
      if (node.type === 'text' && node.maxLines !== undefined) limited.push(node.maxLines);
    });

    expect(Math.max(...limited)).toBe(3);
  });
});
