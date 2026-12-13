import { z } from 'zod';
import { badge, card, stack, text } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitStyle } from '../tree/units.js';
import { FRAME_FITS } from './frame.js';
import { readingIssues } from './reading.js';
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
  const issues: string[] = [...readingIssues(tree, 'sequence')];

  const steps = facts.cards.filter((card) => card.role === 'step');
  if (steps.length < 3 || steps.length > 5) {
    issues.push(`sequence needs 3–5 steps, got ${String(steps.length)}`);
  }
  if (facts.cards.length !== steps.length) {
    issues.push('sequence cards must all be steps');
  }
  for (const step of steps) {
    if (step.texts === 0) issues.push('every step needs text');
  }

  return issues;
}

export const composeSteps = (
  slots: SequenceSlots,
  variation: TreeVariation = {},
  unit: UnitStyle = UNIT_STYLES[RELATION_UNIT],
): TreeNode => {
  const fill = variation.fill === true;
  const steps = slots.steps.map((step, index) => {
    const body: TreeNode[] = [
      text(step.title, unit.body, { maxLines: 2 }),
    ];
    if (step.note !== undefined) {
      body.push(text(step.note, unit.note, { color: 'muted', maxLines: 2 }));
    }

    return card(
      [stack([badge(String(index + 1), 'accent')], { justify: 'center' }), stack(body, { gap: unit.rowGap, grow: 1 })],
      {
        layout: 'row',
        gap: unit.gap,
        align: 'center',
        padding: unit.padding,
        radius: unit.radius,
        width: 'fill',
        role: 'step',
        order: index,
        ...(fill ? { grow: 1 } : {}),
      },
    );
  });

  return stack(
    [
      ...(slots.title === undefined
        ? []
        : [text(slots.title, unit.title, { color: 'ink', align: 'left', maxLines: 2, role: 'title' })]),
      ...steps,
    ],
    { ...(fill ? { grow: 1 } : {}), width: 'fill', padding: unit.padding, gap: unit.gap },
  );
};

const stepsCapacity = { minUnits: 3, maxUnits: 5 } as const;

export const sequence: RelationModule<SequenceSlots> = {
  slots: sequenceSlotsSchema,
  contract: sequenceContract,
  variants: {
    steps: { compose: composeSteps, capacity: stepsCapacity, fit: FRAME_FITS.panel },
  },
};
