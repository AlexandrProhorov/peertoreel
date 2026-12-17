import { z } from 'zod';
import { factsOf, isTitle } from '../tree/facts.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import { composeDialogue } from './dialogue-composition.js';
import { FRAME_FITS } from './frame.js';
import { readingIssues } from './reading.js';
import type { RelationModule } from './relation.js';

/**
 * `dialogue` — a conversation between two sides.
 *
 * The relation owns the content shape (2–8 messages), the invariants and the
 * mapping from composition decisions to a tree. The invariants are semantic,
 * not layout-specific: a dialogue must read as ONE sequence — the order of
 * replies is the order the viewer reads, and the sequence is not split into
 * independent groups.
 */

export {
  DIALOGUE_AXIS_VALUES,
  DIALOGUE_CAPACITY,
  DIALOGUE_PRESET_IDS,
  DialogueCompositionError,
  SPEAKER_LABELS,
  composeDialogue,
  dialogueCapacityIssues,
  dialogueCompositionSchema,
  groupAdjacent,
  speakerLabel,
  validateDialogueComposition,
} from './dialogue-composition.js';

export type {
  BuiltDialogue,
  CompositionIssue,
  CompositionIssueCode,
  DialogueComposition,
  DialogueOrientation,
  DialoguePresetId,
  ReplyGroup,
} from './dialogue-composition.js';

export const dialogueSlotsSchema = z
  .object({
    title: z.string().min(1).max(40),
    messages: z
      .array(
        z.object({
          from: z.enum(['client', 'support']),
          text: z.string().min(1).max(140),
          /** Content-level emphasis: at most one reply matters more than the rest. */
          emphasis: z.boolean().optional(),
        }),
      )
      .min(2)
      .max(8),
  })
  .refine(
    (slots) => slots.messages.filter((message) => message.emphasis === true).length <= 1,
    { message: 'a dialogue may emphasise at most one reply', path: ['messages'] },
  );

export type DialogueSlots = z.infer<typeof dialogueSlotsSchema>;

export function dialogueContract(tree: TreeNode, variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [...readingIssues(tree, 'dialogue')];

  const titleText = facts.plainTexts.filter(isTitle);
  if (titleText.length === 0) issues.push('chat needs a title outside the bubbles');

  const bubbles = facts.cards.filter((fact) => fact.role === 'bubble');
  if (bubbles.length < 2 || bubbles.length > 8) {
    issues.push(`chat needs 2–8 bubbles, got ${String(bubbles.length)}`);
  }
  for (const bubble of bubbles) {
    if (bubble.side === undefined) {
      issues.push('a chat bubble must declare its side');
    }
  }
  if (!bubbles.some((bubble) => bubble.side === 'end')) {
    issues.push('chat needs at least one right-aligned bubble');
  }
  if (!bubbles.some((bubble) => bubble.side === 'start')) {
    issues.push('chat needs at least one left-aligned bubble');
  }

  const emphasized = bubbles.filter((bubble) => bubble.emphasis === true);
  if (emphasized.length > 1) {
    issues.push(`chat needs at most one emphasised reply, got ${String(emphasized.length)}`);
  }
  if (variation.accentSide !== undefined) {
    const side = variation.accentSide === 'right' ? 'end' : 'start';
    if (!emphasized.some((bubble) => bubble.side === side)) {
      issues.push(`the emphasised reply must be on the ${variation.accentSide}`);
    }
  }

  if (variation.avatar === true && !bubbles.some((bubble) => bubble.icons > 0)) {
    issues.push('avatar=true needs an icon inside a bubble');
  }

  if (variation.titleAlign !== undefined) {
    const first = titleText[0];
    const raw = first?.align;
    const align = raw === 'start' ? 'left' : raw === 'end' ? 'right' : (raw ?? 'left');
    if (first !== undefined && align !== variation.titleAlign) {
      issues.push(`title must be aligned ${variation.titleAlign}`);
    }
  }

  return issues;
}

/**
 * Named compositions kept for the legacy frame aliases and the film pipeline.
 * They go through the same pipeline; the model-facing choices land in S6.
 */
const BUBBLES = {
  orientation: 'vertical',
  grouping: 'individual',
  connection: 'none',
  distribution: 'alternating',
  speakerHighlight: 'support',
} as const;

const TIMELINE = {
  orientation: 'vertical',
  grouping: 'individual',
  connection: 'line',
  distribution: 'single-track',
  speakerHighlight: 'none',
} as const;

const GROUPED = {
  orientation: 'vertical',
  grouping: 'speaker-runs',
  connection: 'line',
  distribution: 'single-track',
  speakerHighlight: 'none',
} as const;

/**
 * `bubbles` — each reply is its own plate, the sides alternate by alignment.
 * A chat highlights the participant, not a single reply: every reply of the
 * focused side is coloured, so authorship is never lost. The legacy
 * `accentSide` chooses which participant is focused.
 */
export const composeBubbles = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode =>
  composeDialogue(
    slots,
    {
      ...BUBBLES,
      speakerHighlight: variation.accentSide === 'left' ? 'client' : 'support',
    },
    'bubble',
    variation,
  ).tree;

/**
 * `timeline` — one vertical feed. Replies share one track, the side is shown
 * by a speaker label, and a rail makes the connection visible.
 */
export const composeTimeline = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode => composeDialogue(slots, TIMELINE, 'card', variation).tree;

/**
 * `grouped` — adjacent replies of one side share one plate. `merge` changes the
 * visual grouping only: every reply keeps its order and its emphasis marker.
 */
export const composeGrouped = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode => composeDialogue(slots, GROUPED, 'card', variation).tree;

const capacity = { minUnits: 2, maxUnits: 8 } as const;

export const dialogue: RelationModule<DialogueSlots> = {
  slots: dialogueSlotsSchema,
  contract: dialogueContract,
  variants: {
    bubbles: { compose: composeBubbles, capacity, fit: FRAME_FITS.panel },
    timeline: { compose: composeTimeline, capacity, fit: FRAME_FITS.panel },
    grouped: { compose: composeGrouped, capacity, fit: FRAME_FITS.panel },
  },
};
