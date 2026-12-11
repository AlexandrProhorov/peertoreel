import { z } from 'zod';
import { card, stack, text, title } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import type { RelationModule } from './relation.js';

/**
 * `quantity` — one fact, large.
 *
 * The relation asserts a single value and what it means; there is no order and
 * no peers. The contract allows exactly one value plate and nothing else, so a
 * "set of one" cannot sneak in.
 */

export const quantitySlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  value: z.string().min(1).max(16),
  label: z.string().min(1).max(40),
});

export type QuantitySlots = z.infer<typeof quantitySlotsSchema>;

function textsUnder(node: TreeNode): string[] {
  if (node.type === 'text') return [node.value];
  if (!('children' in node)) return [];
  return node.children.flatMap((child) => textsUnder(child));
}

function valueNode(tree: TreeNode): TreeNode | undefined {
  if (tree.type === 'card' && tree.role === 'value') return tree;
  if (!('children' in tree)) return undefined;
  for (const child of tree.children) {
    const found = valueNode(child);
    if (found !== undefined) return found;
  }
  return undefined;
}

export function quantityContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [];

  const values = facts.cards.filter((card) => card.role === 'value');
  if (values.length !== 1) {
    issues.push(`quantity needs exactly one value, got ${String(values.length)}`);
  }
  if (facts.cards.length !== values.length) {
    issues.push('quantity has no other cards: one value and its label');
  }
  for (const value of values) {
    if (value.texts < 2) issues.push('the value needs both a number and a label');
    if (value.order !== undefined) issues.push('a value is not ordered: values declare no order');
  }

  const node = valueNode(tree);
  if (node !== undefined && !textsUnder(node).some((value) => /\d/u.test(value))) {
    issues.push('quantity needs a numeric value: a phrase is a quote, not a quantity');
  }

  return issues;
}

function composeWith(slots: QuantitySlots, accented: boolean): TreeNode {
  const plate = card(
    [
      text(slots.value, 'display', {
        color: accented ? 'accentInk' : 'ink',
        align: 'center',
      }),
      text(slots.label, 'body', {
        color: accented ? 'accentInk' : 'muted',
        align: 'center',
      }),
    ],
    {
      layout: 'stack',
      gap: 8,
      padding: 32,
      radius: 24,
      width: 'fill',
      fill: accented ? 'accent' : 'surface',
      role: 'value',
    },
  );

  return stack(slots.title === undefined ? [plate] : [title(slots.title, 'center'), plate], {
    grow: 1,
    padding: 24,
    gap: 16,
    justify: 'center',
  });
}

export const composePlate = (slots: QuantitySlots): TreeNode => composeWith(slots, false);
export const composeAccent = (slots: QuantitySlots): TreeNode => composeWith(slots, true);

const oneValue = { minUnits: 1, maxUnits: 1 } as const;

export const quantity: RelationModule<QuantitySlots> = {
  slots: quantitySlotsSchema,
  contract: quantityContract,
  variants: {
    plate: { compose: composePlate, capacity: oneValue },
    accent: { compose: composeAccent, capacity: oneValue },
  },
};
