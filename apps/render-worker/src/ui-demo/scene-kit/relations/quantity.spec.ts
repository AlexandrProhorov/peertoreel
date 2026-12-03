import { describe, expect, it } from 'vitest';
import { card, stack, text } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  composeAccent,
  composePlate,
  quantity,
  quantityContract,
  quantitySlotsSchema,
  type QuantitySlots,
} from './quantity.js';

const slots: QuantitySlots = { title: 'Сколько за год', value: '10 890 ₽', label: 'за год' };

describe('quantity relation', () => {
  it('declares two variants for a single value', () => {
    expect(Object.keys(quantity.variants)).toEqual(['plate', 'accent']);
    for (const variant of Object.values(quantity.variants)) {
      expect(variant.capacity).toEqual({ minUnits: 1, maxUnits: 1 });
    }
  });

  it('satisfies its own contract in both variants', () => {
    for (const [name, variant] of Object.entries(quantity.variants)) {
      const tree = variant.compose(slots);

      expect(treeIssues(tree), name).toEqual([]);
      expect(quantityContract(tree), name).toEqual([]);
    }
  });

  it('is deterministic', () => {
    expect(composePlate(slots)).toEqual(composePlate(slots));
    expect(composeAccent(slots)).toEqual(composeAccent(slots));
  });

  it('rejects content the relation cannot hold', () => {
    expect(quantitySlotsSchema.safeParse({ value: '10 890 ₽' }).success).toBe(false);
  });

  it('rejects a second value or a second card', () => {
    const doubled = stack([
      card([text('10 890 ₽', 'display'), text('за год', 'body')], { role: 'value' }),
      card([text('990 ₽', 'display'), text('в месяц', 'body')], { role: 'value' }),
    ]);

    expect(quantityContract(doubled, {})).toContain('quantity needs exactly one value, got 2');
  });

  it('rejects a value without a label and a value with an order', () => {
    const bare = card([text('10 890 ₽', 'display')], { role: 'value' });
    const ordered = card([text('10 890 ₽', 'display'), text('за год', 'body')], {
      role: 'value',
      order: 0,
    });

    expect(quantityContract(bare, {})).toContain('the value needs both a number and a label');
    expect(quantityContract(ordered, {})).toContain(
      'a value is not ordered: values declare no order',
    );
  });
});
