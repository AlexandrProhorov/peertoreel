import { describe, expect, it } from 'vitest';
import { comparison } from './comparison.js';
import { dialogue } from './dialogue.js';
import { frameShape } from './frame.js';
import { hierarchy } from './hierarchy.js';
import { quantity } from './quantity.js';
import type { RelationModule, RelationVariant } from './relation.js';
import { sequence } from './sequence.js';
import { set } from './set.js';
import type { TreeNode } from '../tree/schema.js';

/**
 * Every variant describes how it sits in the body band, and the description is
 * checked against the tree it actually builds. A form may not claim to hold the
 * band alone while composing a grid.
 */

function pick<S>(module: RelationModule<S>, name: string): RelationVariant<S> {
  const variant = module.variants[name];
  if (variant === undefined) throw new Error(`missing variant ${name}`);

  return variant;
}

const items = (count: number): { items: { title: string }[] } => ({
  items: Array.from({ length: count }, (_, index) => ({ title: `Пункт ${String(index + 1)}` })),
});

const comparisonSlots = (criteria: number) => {
  const objects = [
    { id: 'before', label: 'Раньше' },
    { id: 'now', label: 'Теперь' },
  ];
  const criteriaList = Array.from({ length: criteria }, (_, index) => ({
    id: `c${String(index)}`,
    label: `Критерий ${String(index + 1)}`,
    kind: 'quantitative' as const,
    unit: 'шт',
    direction: 'higher' as const,
  }));

  return {
    objects,
    criteria: criteriaList,
    cells: objects.flatMap((object) =>
      criteriaList.map((criterion) => ({
        objectId: object.id,
        criterionId: criterion.id,
        value: 1,
      })),
    ),
  };
};

const oneCriterion = comparisonSlots(1);
const twoCriteria = comparisonSlots(2);

interface Case {
  readonly id: string;
  readonly fit: { readonly shape: 'panel' | 'dense'; readonly support: readonly string[] };
  readonly tree: TreeNode;
}

const cases: readonly Case[] = [
  { id: 'set/pair', fit: pick(set, 'pair').fit, tree: pick(set, 'pair').compose(items(2)) },
  { id: 'set/quad', fit: pick(set, 'quad').fit, tree: pick(set, 'quad').compose(items(4)) },
  { id: 'set/six', fit: pick(set, 'six').fit, tree: pick(set, 'six').compose(items(6)) },
  {
    id: 'sequence/steps',
    fit: pick(sequence, 'steps').fit,
    tree: pick(sequence, 'steps').compose({
      steps: [{ title: 'Спросил' }, { title: 'Получил' }, { title: 'Забыл' }],
    }),
  },
  {
    id: 'hierarchy/nested',
    fit: pick(hierarchy, 'nested').fit,
    tree: pick(hierarchy, 'nested').compose({
      root: { title: 'ИИ' },
      parts: [{ title: 'Письма' }, { title: 'Поездки' }],
    }),
  },
  {
    id: 'quantity/plate',
    fit: pick(quantity, 'plate').fit,
    tree: pick(quantity, 'plate').compose({ value: '4 из 5', label: 'задач' }),
  },
  {
    id: 'quantity/accent',
    fit: pick(quantity, 'accent').fit,
    tree: pick(quantity, 'accent').compose({ value: '4 из 5', label: 'задач' }),
  },
  {
    id: 'comparison/table',
    fit: pick(comparison, 'table').fit,
    tree: pick(comparison, 'table').compose(oneCriterion),
  },
  {
    id: 'comparison/tableByCriteria',
    fit: pick(comparison, 'tableByCriteria').fit,
    tree: pick(comparison, 'tableByCriteria').compose(oneCriterion),
  },
  {
    id: 'comparison/bars',
    fit: pick(comparison, 'bars').fit,
    tree: pick(comparison, 'bars').compose(oneCriterion),
  },
  {
    id: 'comparison/duel',
    fit: pick(comparison, 'duel').fit,
    tree: pick(comparison, 'duel').compose(oneCriterion),
  },
  {
    id: 'comparison/pairwise',
    fit: pick(comparison, 'pairwise').fit,
    tree: pick(comparison, 'pairwise').compose(oneCriterion),
  },
  {
    id: 'comparison/ranking',
    fit: pick(comparison, 'ranking').fit,
    tree: pick(comparison, 'ranking').compose(oneCriterion),
  },
  {
    id: 'comparison/tradeoff',
    fit: pick(comparison, 'tradeoff').fit,
    tree: pick(comparison, 'tradeoff').compose(twoCriteria),
  },
  {
    id: 'dialogue/bubbles',
    fit: pick(dialogue, 'bubbles').fit,
    tree: pick(dialogue, 'bubbles').compose({
      title: 'Чат',
      messages: [
        { from: 'client', text: 'Спланируй выходные' },
        { from: 'support', text: 'Готово: три варианта' },
      ],
    }),
  },
];

describe('frame fit', () => {
  it.each(cases.map((entry) => [entry.id, entry] as const))(
    '%s builds the shape it declares',
    (_id, entry) => {
      expect(frameShape(entry.tree)).toBe(entry.fit.shape);
    },
  );

  it('a panel holds the band alone, a dense form asks for one neighbour', () => {
    for (const entry of cases) {
      expect(entry.fit.support.length === 0).toBe(entry.fit.shape === 'panel');
    }
  });

  it('a set reads vertically when the band is tall', () => {
    const quad = pick(set, 'quad');
    const tree = quad.compose(items(4), { orientation: 'vertical' });

    expect(frameShape(tree)).toBe('panel');
    expect(set.contract(tree)).toEqual([]);
  });
});
