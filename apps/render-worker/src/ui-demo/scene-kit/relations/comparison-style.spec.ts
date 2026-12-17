import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ComparisonSlots } from './comparison.js';
import { comparisonContract, composeComparison, COMPARISON_VIEWS } from './comparison.js';
import { COMPARISON_PRESET_IDS, COMPARISON_PRESETS } from './style.js';
import { treeIssues, type TreeNode } from '../tree/schema.js';

const STYLE_KEYS = new Set([
  'fill',
  'padding',
  'paddingX',
  'paddingY',
  'radius',
  'gap',
  'marker',
]);

/** The semantic reading of a tree: everything except how it is painted. */
function reading(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((entry) => reading(entry));
  if (value === null || typeof value !== 'object') return value;

  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !STYLE_KEYS.has(key))
      .map(([key, entry]) => [key, reading(entry)]),
  );
}

function cards(node: TreeNode, role: string): Array<{ type: 'card'; fill?: string }> {
  const found: Array<{ type: 'card'; fill?: string }> = [];
  if (node.type === 'card' && node.role === role) found.push(node);
  if ('children' in node) {
    for (const child of node.children) found.push(...cards(child, role));
  }
  return found;
}

const PRICES: ComparisonSlots = {
  title: 'Цены',
  objects: [
    { id: 'start', label: 'Старт' },
    { id: 'base', label: 'Базовый' },
    { id: 'pro', label: 'Pro' },
  ],
  criteria: [{ id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' }],
  cells: [
    { objectId: 'start', criterionId: 'price', value: 0 },
    { objectId: 'base', criterionId: 'price', value: 490 },
    { objectId: 'pro', criterionId: 'price', value: 990 },
  ],
  reference: [{ criterionId: 'price', objectId: 'base' }],
};

const TABLE: ComparisonSlots = {
  ...PRICES,
  criteria: [
    ...PRICES.criteria,
    { id: 'features', label: 'Функции', kind: 'quantitative', unit: 'шт.', direction: 'higher' },
  ],
  cells: [
    ...PRICES.cells,
    { objectId: 'start', criterionId: 'features', value: 3 },
    { objectId: 'base', criterionId: 'features', value: 10 },
    { objectId: 'pro', criterionId: 'features', value: 50 },
  ],
};

const DUEL: ComparisonSlots = {
  ...PRICES,
  objects: PRICES.objects.slice(0, 2),
  cells: PRICES.cells.slice(0, 2),
};

const PAIRWISE: ComparisonSlots = {
  ...DUEL,
  criteria: [{ id: 'support', label: 'Поддержка', kind: 'categorical', categories: ['e-mail', '24/7'] }],
  cells: [
    { objectId: 'start', criterionId: 'support', value: 'e-mail' },
    { objectId: 'base', criterionId: 'support', value: '24/7' },
  ],
  reference: [],
};

const VIEWS: ReadonlyArray<{
  readonly view: (typeof COMPARISON_VIEWS)[number];
  readonly slots: ComparisonSlots;
  readonly input?: { rankBy?: string; xBy?: string; yBy?: string };
}> = [
  { view: 'duel', slots: DUEL },
  { view: 'pairwise', slots: PAIRWISE },
  { view: 'table', slots: TABLE },
  { view: 'ranking', slots: PRICES, input: { rankBy: 'price' } },
  { view: 'tradeoff', slots: TABLE, input: { xBy: 'price', yBy: 'features' } },
];

describe('comparison presets', () => {
  it('keeps style in the preset table, not in the relation', () => {
    const source = readFileSync(new URL('./comparison.ts', import.meta.url), 'utf8');

    expect(source).not.toMatch(/\b(padding|radius|gap):\s*\d/u);
    expect(source).not.toMatch(/\bfill:\s*'(?:none|surface|accent|ink)'/u);
  });

  it('declares two presets with explicit capabilities', () => {
    expect(COMPARISON_PRESET_IDS).toEqual(['plate', 'plain']);
    expect(COMPARISON_PRESETS.plate.affordances).toContain('plate');
    expect(COMPARISON_PRESETS.plain.affordances).not.toContain('plate');
    expect(COMPARISON_PRESETS.plain.plate).toBe(false);
  });

  it.each(VIEWS)('renders $view with both presets and a clean contract', ({ slots, view, input }) => {
    for (const preset of COMPARISON_PRESET_IDS) {
      const built = composeComparison(slots, { view, ...input }, preset);

      expect(built.preset).toBe(preset);
      expect(treeIssues(built.tree)).toEqual([]);
      expect(comparisonContract(built.tree)).toEqual([]);
    }
  });

  it.each(VIEWS)('does not change the $view reading with the preset', ({ slots, view, input }) => {
    const plate = composeComparison(slots, { view, ...input }, 'plate');
    const plain = composeComparison(slots, { view, ...input }, 'plain');

    expect(reading(plain.tree)).toEqual(reading(plate.tree));
  });

  it('paints cells only where the preset allows a plate', () => {
    const plate = composeComparison(TABLE, { view: 'table' }, 'plate').tree;
    const plain = composeComparison(TABLE, { view: 'table' }, 'plain').tree;

    expect(cards(plate, 'cell').every((card) => card.fill === 'surface')).toBe(true);
    expect(cards(plain, 'cell').every((card) => card.fill === undefined || card.fill === 'none')).toBe(
      true,
    );
  });
});
