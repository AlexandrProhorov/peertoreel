import { describe, expect, it } from 'vitest';
import { card, row, stack, text, title } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  composeSteps,
  sequence,
  sequenceContract,
  sequenceSlotsSchema,
  type SequenceSlots,
} from './sequence.js';

const steps = (count: number): SequenceSlots['steps'] =>
  Array.from({ length: count }, (_, index) => ({
    title: `Шаг ${String(index + 1)}`,
    note: `Что происходит на шаге ${String(index + 1)}`,
  }));

const step = (order: number, value: string) =>
  card([text(value, 'card')], { width: 'fill', role: 'step', order });

describe('sequence relation', () => {
  it('declares one order-preserving variant', () => {
    expect(Object.keys(sequence.variants)).toEqual(['steps']);
    expect(sequence.variants.steps?.capacity).toEqual({ minUnits: 3, maxUnits: 5 });
  });

  it('composes 3–5 steps and passes its own contract', () => {
    for (const count of [3, 4, 5]) {
      const tree = composeSteps({ title: 'Оплата', steps: steps(count) });

      expect(treeIssues(tree), String(count)).toEqual([]);
      expect(sequenceContract(tree), String(count)).toEqual([]);
    }
  });

  it('is deterministic for the same slots', () => {
    expect(composeSteps({ steps: steps(4) })).toEqual(composeSteps({ steps: steps(4) }));
  });

  it('rejects content the relation cannot hold', () => {
    expect(sequenceSlotsSchema.safeParse({ steps: steps(2) }).success).toBe(false);
    expect(sequenceSlotsSchema.safeParse({ steps: steps(6) }).success).toBe(false);
  });

  it('rejects steps whose reading order differs from their declared order', () => {
    const swapped = stack([step(1, 'Второй'), step(0, 'Первый'), step(2, 'Третий')]);

    expect(sequenceContract(swapped, {})).toContain(
      'sequence must read in the declared order 0..n-1, got 1, 0, 2',
    );
  });

  it('rejects cards that are not steps', () => {
    const tree = stack([
      step(0, 'Первый'),
      step(1, 'Второй'),
      card([text('Просто карточка', 'card')], { width: 'fill' }),
    ]);

    expect(sequenceContract(tree, {})).toContain('sequence cards must all be steps');
  });

  it('rejects a split that reorders the steps across parallel groups', () => {
    const split = stack([
      title('Шаги', 'left'),
      row([stack([step(0, 'Первый'), step(2, 'Третий')]), stack([step(1, 'Второй')])]),
    ]);

    expect(sequenceContract(split, {})).toContain(
      'sequence must read in the declared order 0..n-1, got 0, 2, 1',
    );
  });

  it('accepts a horizontal row in the declared order', () => {
    const rowOfSteps = stack([
      title('Шаги', 'left'),
      row([step(0, 'Первый'), step(1, 'Второй'), step(2, 'Третий')], { gap: 12 }),
    ]);

    expect(sequenceContract(rowOfSteps, {})).toEqual([]);
  });
});
