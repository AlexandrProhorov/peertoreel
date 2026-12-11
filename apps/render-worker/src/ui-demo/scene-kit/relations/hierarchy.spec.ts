import { describe, expect, it } from 'vitest';
import { card, row, text } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  composeNested,
  hierarchy,
  hierarchyContract,
  hierarchySlotsSchema,
  type HierarchySlots,
} from './hierarchy.js';

const slots: HierarchySlots = {
  title: 'Что входит в Pro',
  root: { title: 'Pro', note: '990 ₽ в месяц' },
  parts: [{ title: 'Всё из Базового' }, { title: 'Расширенные функции' }],
};

describe('hierarchy relation', () => {
  it('declares one nested variant for 2–4 parts', () => {
    expect(Object.keys(hierarchy.variants)).toEqual(['nested']);
    expect(hierarchy.variants.nested?.capacity).toEqual({ minUnits: 2, maxUnits: 4 });
  });

  it('composes 2–4 parts and passes its own contract', () => {
    for (const count of [2, 3, 4]) {
      const tree = composeNested({
        ...slots,
        parts: Array.from({ length: count }, (_, index) => ({ title: `Часть ${String(index + 1)}` })),
      });

      expect(treeIssues(tree), String(count)).toEqual([]);
      expect(hierarchyContract(tree), String(count)).toEqual([]);
    }
  });

  it('is deterministic', () => {
    expect(composeNested(slots)).toEqual(composeNested(slots));
  });

  it('rejects content the relation cannot hold', () => {
    expect(hierarchySlotsSchema.safeParse({ root: slots.root, parts: [{ title: 'Одна' }] }).success).toBe(
      false,
    );
  });

  it('rejects parts that are not nested inside the root', () => {
    const part = (title: string) => card([text(title, 'body')], { role: 'part' });
    const flat = row([
      card([text('Pro', 'card')], { role: 'root' }),
      part('Всё из Базового'),
      part('Расширенные функции'),
    ]);

    expect(hierarchyContract(flat, {})).toContain(
      'hierarchy parts must be nested inside the root',
    );
  });

  it('rejects an ordered hierarchy', () => {
    const ordered = composeNested(slots);
    const serialized = JSON.stringify(ordered).replace('"role":"root"', '"role":"root","order":0');

    expect(hierarchyContract(JSON.parse(serialized) as typeof ordered, {})).toContain(
      'a hierarchy has no order: cards declare no order',
    );
  });
});
