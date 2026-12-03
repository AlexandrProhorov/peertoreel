import { z } from 'zod';
import { card, row, stack, text, title } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeCard, TreeVariation, TreeNode } from '../tree/schema.js';
import type { RelationModule } from './relation.js';

/**
 * `comparison` — two comparable sides.
 *
 * The relation asserts exactly two positions and one emphasis. A side declares
 * `role: 'side'` and its position (`order` 0 = left/first, 1 = right/second);
 * the contract rejects a different count, a missing position or a different
 * emphasis. The layout may put the sides side by side or stack them; both keep
 * the order.
 */

export const comparisonSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  left: z.object({ label: z.string().min(1).max(24), value: z.string().min(1).max(16) }),
  right: z.object({ label: z.string().min(1).max(24), value: z.string().min(1).max(16) }),
  accent: z.enum(['left', 'right']).default('right'),
});

export type ComparisonSlots = z.infer<typeof comparisonSlotsSchema>;

export function comparisonContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [];

  const sides = facts.cards.filter((card) => card.role === 'side');
  if (sides.length !== 2) {
    issues.push(`comparison needs exactly two sides, got ${String(sides.length)}`);
  }
  if (facts.cards.length !== sides.length) {
    issues.push('comparison cards must all be sides');
  }
  for (const side of sides) {
    if (side.texts < 2) issues.push('every side needs a label and a value');
    if (side.order === undefined) issues.push('every side must declare its position');
  }

  const orders = sides.map((side) => side.order);
  if (orders.some((order) => order === undefined) || orders.some((order, index) => order !== index)) {
    issues.push(`comparison sides must be positioned 0, 1, got ${orders.map(String).join(', ')}`);
  }
  const accented = sides.filter((side) => side.fill === 'accent');
  if (accented.length !== 1) {
    issues.push(`comparison needs exactly one accented side, got ${String(accented.length)}`);
  }

  return issues;
}

function side(
  part: ComparisonSlots['left'],
  position: 0 | 1,
  accented: boolean,
): TreeCard {
  return card(
    [
      text(part.label, 'body', {
        color: accented ? 'accentInk' : 'muted',
        maxLines: 1,
      }),
      text(part.value, 'headline', {
        color: accented ? 'accentInk' : 'ink',
        maxLines: 2,
      }),
    ],
    {
      gap: 8,
      padding: 16,
      radius: 20,
      width: 'fill',
      fill: accented ? 'accent' : 'surface',
      role: 'side',
      order: position,
    },
  );
}

function composeSides(slots: ComparisonSlots, stacked: boolean): TreeNode {
  const sides = [
    side(slots.left, 0, slots.accent === 'left'),
    side(slots.right, 1, slots.accent === 'right'),
  ];
  const body = stacked
    ? stack(sides, { gap: 12 })
    : row(sides, { gap: 16, align: 'stretch' });

  return stack(slots.title === undefined ? [body] : [title(slots.title, 'left'), body], {
    grow: 1,
    padding: 24,
    gap: 16,
  });
}

export const composeSplit = (slots: ComparisonSlots): TreeNode => composeSides(slots, false);
export const composeStacked = (slots: ComparisonSlots): TreeNode => composeSides(slots, true);

const twoSides = { minUnits: 2, maxUnits: 2 } as const;

export const comparison: RelationModule<ComparisonSlots> = {
  slots: comparisonSlotsSchema,
  contract: comparisonContract,
  variants: {
    split: { compose: composeSplit, capacity: twoSides },
    stacked: { compose: composeStacked, capacity: twoSides },
  },
};
