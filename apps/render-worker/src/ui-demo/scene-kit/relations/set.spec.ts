import { describe, expect, it } from 'vitest';
import { card, stack, text } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  composePair,
  composeQuad,
  composeSix,
  set,
  setContract,
  setSlotsSchema,
  type SetSlots,
} from './set.js';

const items = (count: number): SetSlots['items'] =>
  Array.from({ length: count }, (_, index) => ({
    title: `Факт ${String(index + 1)}`,
    note: `Подпись ${String(index + 1)}`,
  }));

const three: SetSlots = { items: items(3) };

describe('set relation', () => {
  it('declares a variant per supported count', () => {
    expect(Object.keys(set.variants)).toEqual(['pair', 'quad', 'six']);
    expect(set.variants.pair?.capacity).toEqual({ minUnits: 2, maxUnits: 2 });
    expect(set.variants.quad?.capacity).toEqual({ minUnits: 4, maxUnits: 4 });
    expect(set.variants.six?.capacity).toEqual({ minUnits: 6, maxUnits: 6 });
  });

  it('composes every supported count and passes its own contract', () => {
    for (const [tree, count] of [
      [composePair({ items: items(2) }), 2],
      [composeQuad({ items: items(4) }), 4],
      [composeSix({ items: items(6) }), 6],
    ] as const) {
      expect(treeIssues(tree), String(count)).toEqual([]);
      expect(setContract(tree), String(count)).toEqual([]);
    }
  });

  it('is deterministic for the same slots', () => {
    expect(composeQuad({ items: items(4) })).toEqual(composeQuad({ items: items(4) }));
  });

  it('rejects a count no variant can hold', () => {
    expect(setContract(composeQuad({ items: items(3) }), {})).toContain(
      'set needs 2, 4 or 6 tiles, got 3',
    );
    expect(setSlotsSchema.safeParse(three).success).toBe(true);
  });

  it('rejects content the relation cannot hold', () => {
    expect(setSlotsSchema.safeParse({ items: items(1) }).success).toBe(false);
    expect(setSlotsSchema.safeParse({ items: items(7) }).success).toBe(false);
  });

  it('rejects tiles that claim order or a role', () => {
    const tree = stack([
      card([text('Раз', 'card')], { width: 'fill', role: 'step', order: 0 }),
      card([text('Два', 'card')], { width: 'fill' }),
      card([text('Три', 'card')], { width: 'fill' }),
      card([text('Четыре', 'card')], { width: 'fill' }),
    ]);

    expect(setContract(tree, {})).toContain(
      'a set is neither a conversation nor a sequence: tiles declare no role',
    );
    expect(setContract(tree, {})).toContain('a set has no order: tiles declare no order');
  });
});
