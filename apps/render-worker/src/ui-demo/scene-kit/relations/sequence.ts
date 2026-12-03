import { z } from 'zod';
import { badge, card, stack, text, title } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import { sequenceIssues } from './reading.js';
import type { RelationModule } from './relation.js';

/**
 * `sequence` — ordered steps.
 *
 * Unlike `set`, order is the meaning: every step declares its position, the
 * reading order is the step order, and the contract rejects a tree where the
 * order is missing, duplicated or split across parallel groups.
 */

export const sequenceSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  steps: z
    .array(
      z.object({
        title: z.string().min(1).max(40),
        note: z.string().min(1).max(60).optional(),
      }),
    )
    .min(3)
    .max(5),
});

export type SequenceSlots = z.infer<typeof sequenceSlotsSchema>;

export function sequenceContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [...sequenceIssues(tree, 'sequence')];

  const steps = facts.cards.filter((card) => card.role === 'step');
  if (steps.length < 3 || steps.length > 5) {
    issues.push(`sequence needs 3–5 steps, got ${String(steps.length)}`);
  }
  if (facts.cards.length !== steps.length) {
    issues.push('sequence cards must all be steps');
  }
  for (const step of steps) {
    if (step.texts === 0) issues.push('every step needs text');
    if (step.order === undefined) issues.push('every step must declare its order');
  }

  const orders = steps.map((step) => step.order);
  if (orders.some((order) => order === undefined)) {
    issues.push(`sequence steps must be ordered 0..n-1, got ${orders.map(String).join(', ')}`);
  } else if (orders.some((order, index) => order !== index)) {
    issues.push(`sequence steps must be ordered 0..n-1, got ${orders.map(String).join(', ')}`);
  }

  return issues;
}

export const composeSteps = (
  slots: SequenceSlots,
  _variation: TreeVariation = {},
): TreeNode => {
  const steps = slots.steps.map((step, index) => {
    const body: TreeNode[] = [
      text(step.title, 'card', { maxLines: 2 }),
    ];
    if (step.note !== undefined) {
      body.push(text(step.note, 'caption', { color: 'muted', maxLines: 2 }));
    }

    return card(
      [badge(String(index + 1), 'accent'), stack(body, { gap: 4, grow: 1 })],
      {
        layout: 'row',
        gap: 12,
        align: 'start',
        padding: 16,
        radius: 16,
        width: 'fill',
        role: 'step',
        order: index,
      },
    );
  });

  return stack(slots.title === undefined ? steps : [title(slots.title, 'left'), ...steps], {
    grow: 1,
    padding: 24,
    gap: 12,
  });
};

const stepsCapacity = { minUnits: 3, maxUnits: 5 } as const;

export const sequence: RelationModule<SequenceSlots> = {
  slots: sequenceSlotsSchema,
  contract: sequenceContract,
  variants: {
    steps: { compose: composeSteps, capacity: stepsCapacity },
  },
};
