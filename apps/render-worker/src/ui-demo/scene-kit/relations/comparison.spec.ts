import { describe, expect, it } from 'vitest';
import { card, row, stack, text } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  comparison,
  comparisonContract,
  comparisonSlotsSchema,
  composeSplit,
  composeStacked,
  type ComparisonSlots,
} from './comparison.js';

const slots: ComparisonSlots = {
  title: 'Тарифы',
  left: { label: 'Базовый', value: '490 ₽' },
  right: { label: 'Pro', value: '990 ₽' },
  accent: 'right',
};

describe('comparison relation', () => {
  it('declares two order-preserving variants', () => {
    expect(Object.keys(comparison.variants)).toEqual(['split', 'stacked']);
    for (const variant of Object.values(comparison.variants)) {
      expect(variant.capacity).toEqual({ minUnits: 2, maxUnits: 2 });
    }
  });

  it('satisfies its own contract in both variants and both accents', () => {
    for (const [name, variant] of Object.entries(comparison.variants)) {
      for (const accent of ['left', 'right'] as const) {
        const tree = variant.compose({ ...slots, accent });

        expect(treeIssues(tree), name).toEqual([]);
        expect(comparisonContract(tree), `${name}/${accent}`).toEqual([]);
      }
    }
  });

  it('is deterministic per variant', () => {
    expect(composeSplit(slots)).toEqual(composeSplit(slots));
    expect(composeStacked(slots)).toEqual(composeStacked(slots));
  });

  it('rejects content the relation cannot hold', () => {
    expect(
      comparisonSlotsSchema.safeParse({
        left: slots.left,
        accent: 'left',
      }).success,
    ).toBe(false);
  });

  it('rejects a third side or a missing position', () => {
    const side = (position: number | undefined) =>
      card([text('Метка', 'body'), text('999 ₽', 'headline')], {
        width: 'fill',
        fill: 'surface',
        role: 'side',
        ...(position === undefined ? {} : { order: position }),
      });

    expect(
      comparisonContract(
        row([side(0), side(1), card([text('Третий', 'card')], { role: 'side', order: 2 })]),
        {},
      ),
    ).toContain('comparison needs exactly two sides, got 3');

    expect(comparisonContract(row([side(0), side(undefined)]), {})).toContain(
      'every side must declare its position',
    );
  });

  it('requires exactly one accented side', () => {
    const plain = stack([
      card([text('A', 'body'), text('1 ₽', 'headline')], { role: 'side', order: 0 }),
      card([text('B', 'body'), text('2 ₽', 'headline')], { role: 'side', order: 1 }),
    ]);

    expect(comparisonContract(plain, {})).toContain(
      'comparison needs exactly one accented side, got 0',
    );
  });
});
