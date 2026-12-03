import { z } from 'zod';
import { card, icon, row, stack, text, title } from '../frames/blocks.js';
import { factsOf, isTitle } from '../tree/facts.js';
import type { TreeCard, TreeVariation, TreeNode } from '../tree/schema.js';
import { readingIssues } from './reading.js';
import type { RelationModule } from './relation.js';

/**
 * `dialogue` — a conversation between two sides.
 *
 * The relation owns the content shape (2–5 messages), the invariants and its
 * compositions. The invariants are semantic, not layout-specific: a dialogue
 * must read as ONE sequence — the order of replies is the order the viewer
 * reads, and the sequence is not split into independent groups. Any composition
 * that keeps that reading may be a variant; a two-column split does not keep it
 * and therefore is not a dialogue.
 */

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
      .max(5),
  })
  .refine(
    (slots) => slots.messages.filter((message) => message.emphasis === true).length <= 1,
    { message: 'a dialogue may emphasise at most one reply', path: ['messages'] },
  );

export type DialogueSlots = z.infer<typeof dialogueSlotsSchema>;

function sideFor(from: DialogueSlots['messages'][number]['from']): 'start' | 'end' {
  return from === 'client' ? 'start' : 'end';
}

/**
 * Which reply carries the semantic emphasis; `null` means none.
 *
 * The marker belongs to the content (`message.emphasis`), never to composition:
 * composition only decides how the marked reply is shown. `accentSide` is the
 * legacy film knob — a stand-in for content emphasis until the director sets the
 * marker — and picks the last reply on that side. It disappears in S3.
 */
function emphasisIndexOf(
  messages: DialogueSlots['messages'],
  variation: TreeVariation,
): number | null {
  const declared = messages.findIndex((message) => message.emphasis === true);
  if (declared >= 0) return declared;

  if (variation.accentSide !== undefined) {
    const side = variation.accentSide === 'right' ? 'end' : 'start';
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message !== undefined && sideFor(message.from) === side) return index;
    }
  }

  return null;
}

export function dialogueContract(tree: TreeNode, variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [...readingIssues(tree, 'dialogue')];

  const titleText = facts.plainTexts.filter(isTitle);
  if (titleText.length === 0) issues.push('chat needs a title outside the bubbles');

  const bubbles = facts.cards.filter((fact) => fact.role === 'bubble');
  if (bubbles.length < 2 || bubbles.length > 5) {
    issues.push(`chat needs 2–5 bubbles, got ${String(bubbles.length)}`);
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

interface ReplySizing {
  readonly width: 'fit' | 'fill';
  readonly maxWidth?: number;
  readonly align: 'start' | 'center';
}

/** One reply plate; the order and the emphasis marker are set once, here. */
function replyCard(
  message: DialogueSlots['messages'][number],
  order: number,
  accented: boolean,
  variation: TreeVariation,
  sizing: ReplySizing,
): TreeCard {
  const inner: TreeNode[] = [];
  if (variation.avatar === true && message.from === 'support') {
    inner.push(icon('owl', 32));
  }
  inner.push(
    text(message.text, 'body', {
      color: accented ? 'accentInk' : 'ink',
      maxLines: 4,
    }),
  );

  const withAvatar = inner.length > 1;
  return card(inner, {
    layout: withAvatar ? 'row' : 'stack',
    ...(withAvatar ? { gap: 8, align: sizing.align } : {}),
    fill: accented ? 'accent' : 'surface',
    radius: 16,
    padding: 12,
    width: sizing.width,
    ...(sizing.maxWidth === undefined ? {} : { maxWidth: sizing.maxWidth }),
    role: 'bubble',
    side: sideFor(message.from),
    order,
    ...(accented ? { emphasis: true } : {}),
  });
}

export interface ReplyGroup {
  readonly side: 'start' | 'end';
  readonly replies: Array<{
    readonly message: DialogueSlots['messages'][number];
    readonly order: number;
  }>;
}

/**
 * `merge` operation: maximal runs of adjacent replies from the same side.
 *
 * The sequence itself is untouched: orders stay as they were, so a merge can
 * never hide a reorder. Non-adjacent replies are never put into one group.
 */
export function groupAdjacent(messages: DialogueSlots['messages']): ReplyGroup[] {
  const groups: ReplyGroup[] = [];
  for (const [order, message] of messages.entries()) {
    const side = sideFor(message.from);
    const last = groups[groups.length - 1];
    if (last !== undefined && last.side === side) {
      last.replies.push({ message, order });
    } else {
      groups.push({ side, replies: [{ message, order }] });
    }
  }
  return groups;
}

/** `bubbles` — each reply is its own plate, the sides alternate by alignment. */
export const composeBubbles = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode => {
  const emphasisIndex = emphasisIndexOf(slots.messages, variation);
  const titleAlign = variation.titleAlign ?? 'left';

  const bubbles = slots.messages.map((message, index) => {
    const bubble = replyCard(message, index, index === emphasisIndex, variation, {
      width: 'fit',
      maxWidth: 75,
      align: 'center',
    });

    return row([bubble], { justify: sideFor(message.from) === 'end' ? 'end' : 'start' });
  });

  return stack([title(slots.title, titleAlign), ...bubbles], { grow: 1, padding: 24, gap: 12 });
};

/**
 * `timeline` — one vertical feed. Every reply is a full-width plate in the same
 * column; the side is carried by the plate fill, not by alignment. The reading
 * order is the reply order, top to bottom.
 */
export const composeTimeline = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode => {
  const emphasisIndex = emphasisIndexOf(slots.messages, variation);
  const titleAlign = variation.titleAlign ?? 'left';

  const entries = slots.messages.map((message, index) =>
    replyCard(message, index, index === emphasisIndex, variation, {
      width: 'fill',
      maxWidth: 75,
      align: 'start',
    }),
  );

  return stack([title(slots.title, titleAlign), ...entries], { grow: 1, padding: 24, gap: 12 });
};

/**
 * `grouped` — adjacent replies of one side share one plate.
 *
 * `merge` changes the visual grouping only: every reply keeps its declared
 * order and its emphasis marker, so the sequence is still readable and checked.
 */
export const composeGrouped = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode => {
  const emphasisIndex = emphasisIndexOf(slots.messages, variation);
  const titleAlign = variation.titleAlign ?? 'left';

  const groups = groupAdjacent(slots.messages).map((group) =>
    card(
      [
        stack(
          group.replies.map(({ message, order }) =>
            replyCard(message, order, order === emphasisIndex, variation, {
              width: 'fill',
              maxWidth: 100,
              align: 'start',
            }),
          ),
          { gap: 8 },
        ),
      ],
      { width: 'fill', padding: 12, radius: 16, gap: 8 },
    ),
  );

  return stack([title(slots.title, titleAlign), ...groups], { grow: 1, padding: 24, gap: 12 });
};

const capacity = { minUnits: 2, maxUnits: 5 } as const;

export const dialogue: RelationModule<DialogueSlots> = {
  slots: dialogueSlotsSchema,
  contract: dialogueContract,
  variants: {
    bubbles: { compose: composeBubbles, capacity },
    timeline: { compose: composeTimeline, capacity },
    grouped: { compose: composeGrouped, capacity },
  },
};
