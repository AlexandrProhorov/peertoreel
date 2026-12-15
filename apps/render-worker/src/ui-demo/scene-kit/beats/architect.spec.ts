import { describe, expect, it } from 'vitest';
import { card, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import {
  BeatAssemblyError,
  architectPlanSchema,
  assembleBeatPlan,
  checkArchitectPlan,
  normalizeArchitectPlan,
  type ArchitectPlan,
} from './architect.js';

const block: TreeNode = card([text('блок', 'body')], { fill: 'surface' });

function architect(overrides: Partial<ArchitectPlan> = {}): ArchitectPlan {
  return architectPlanSchema.parse({
    id: 'demo',
    themeId: 'studio-dark',
    thesis: { lines: [{ segments: [{ text: 'тезис' }] }], align: 'center', plate: 'none' },
    shelves: [
      { share: 0.15, role: 'air' },
      { share: 0.09, role: 'thesis' },
      { share: 0.1, role: 'air' },
      { share: 0.3, role: 'block', kind: 'panel', intent: 'карточка', align: 'stretch', padding: 0 },
      { share: 0.36, role: 'air' },
    ],
    ...overrides,
  });
}

describe('architect plan', () => {
  it('requires one thesis shelf, a block shelf and air at both ends', () => {
    expect(
      architectPlanSchema.safeParse({
        id: 'x',
        themeId: 'studio-dark',
        thesis: { lines: [{ segments: [{ text: 'тезис' }] }] },
        shelves: [
          { share: 0.5, role: 'thesis' },
          { share: 0.5, role: 'block', kind: 'panel', intent: 'x' },
        ],
      }).success,
    ).toBe(false);
    expect(
      architectPlanSchema.safeParse({
        id: 'x',
        themeId: 'studio-dark',
        thesis: { lines: [{ segments: [{ text: 'тезис' }] }] },
        shelves: [
          { share: 0.5, role: 'block', kind: 'panel', intent: 'x' },
          { share: 0.5, role: 'thesis' },
        ],
      }).success,
    ).toBe(false);
  });

  it('merges detailer blocks by shelf index', () => {
    const plan = assembleBeatPlan(architect(), { '3': block });

    expect(plan.shelves[3]?.role).toBe('block');
    if (plan.shelves[3]?.role !== 'block') return;
    expect(plan.shelves[3].block).toEqual(block);
    expect(plan.shelves[3].align).toBe('stretch');
    expect(plan.shelves[3].padding).toBe(0);
  });

  it('fails loudly on a missing or extra block', () => {
    expect(() => assembleBeatPlan(architect(), {})).toThrow(BeatAssemblyError);
    expect(() => assembleBeatPlan(architect(), { '3': block, '9': block })).toThrow(BeatAssemblyError);
  });

  it('repairs missing side padding on wide surfaces and undersized thesis/anchor shelves', () => {
    const base = architect();
    const before = base.shelves[3];
    if (before?.role !== 'block') throw new Error('expected block');
    const plan = architectPlanSchema.parse({
      ...base,
      shelves: base.shelves.map((shelf, index) => (index === 3 ? { ...shelf, paddingX: 0, paddingY: 0 } : shelf)),
    });
    const { plan: repaired, repairs } = normalizeArchitectPlan(plan);
    const shelf = repaired.shelves[3];
    if (shelf?.role !== 'block') throw new Error('expected block');

    expect(shelf.paddingX).toBe(32);
    expect(shelf.paddingY).toBe(0);
    expect(repairs.some((line) => line.includes('side padding'))).toBe(true);
  });

  it('warns about missing air, a lone block and non-stretch wide panels', () => {
    const issues = checkArchitectPlan(
      architect({
        shelves: [
          { share: 0.05, role: 'air' },
          { share: 0.09, role: 'thesis' },
          { share: 0.76, role: 'block', kind: 'panel', intent: 'x', align: 'center', padding: 0 },
          { share: 0.1, role: 'air' },
        ],
      }),
    );
    const rules = issues.map((issue) => issue.rule);

    expect(rules).toContain('air');
    expect(rules).toContain('anchor');
    expect(rules).toContain('bleed');
  });
});
