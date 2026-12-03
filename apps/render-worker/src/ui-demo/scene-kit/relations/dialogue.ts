import { z } from 'zod';
import { card, icon, row, stack, text, title } from '../frames/blocks.js';
import { factsOf, isTitle } from '../tree/facts.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import { sequenceIssues } from './reading.js';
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

export const dialogueSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  messages: z
    .array(
      z.object({
        from: z.enum(['client', 'support']),
        text: z.string().min(1).max(140),
      }),
    )
    .min(2)
    .max(5),
});

export type DialogueSlots = z.infer<typeof dialogueSlotsSchema>;

export function dialogueContract(tree: TreeNode, variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [...sequenceIssues(tree, 'dialogue')];

  const titleText = facts.plainTexts.filter(isTitle);
  if (titleText.length === 0) issues.push('chat needs a title outside the bubbles');

  const bubbles = facts.cards.filter((fact) => fact.role === 'bubble');
  if (bubbles.length < 2 || bubbles.length > 5) {
    issues.push(`chat needs 2–5 bubbles, got ${String(bubbles.length)}`);
  }
  for (const bubble of bubbles) {
    if (bubble.maxWidth === undefined || bubble.maxWidth > 75) {
      issues.push('a chat bubble must declare maxWidth ≤ 75');
    }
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

  if (variation.accentSide !== undefined) {
    const side = variation.accentSide === 'right' ? 'end' : 'start';
    const accent = bubbles.filter((bubble) => bubble.fill === 'accent');
    if (!accent.some((bubble) => bubble.side === side)) {
      issues.push(`accent bubbles must be on the ${variation.accentSide}`);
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

function accentedOn(side: 'start' | 'end', accentSide: 'left' | 'right'): boolean {
  return (side === 'start' && accentSide === 'left') || (side === 'end' && accentSide === 'right');
}

/** `bubbles` — each reply is its own plate, the sides alternate by alignment. */
export const composeBubbles = (
  slots: DialogueSlots,
  variation: TreeVariation = {},
): TreeNode => {
  const accentSide = variation.accentSide ?? 'right';
  const titleAlign = variation.titleAlign ?? 'left';

  const bubbles = slots.messages.map((message) => {
    const side = message.from === 'client' ? 'start' : 'end';
    const accented = accentedOn(side, accentSide);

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
    const bubble = card(inner, {
      layout: withAvatar ? 'row' : 'stack',
      ...(withAvatar ? { gap: 8, align: 'center' as const } : {}),
      fill: accented ? 'accent' : 'surface',
      radius: 16,
      padding: 12,
      width: 'fit',
      maxWidth: 75,
      role: 'bubble',
      side,
    });

    return row([bubble], { justify: side === 'end' ? 'end' : 'start' });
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
  const accentSide = variation.accentSide ?? 'right';
  const titleAlign = variation.titleAlign ?? 'left';

  const entries = slots.messages.map((message) => {
    const side = message.from === 'client' ? 'start' : 'end';
    const accented = accentedOn(side, accentSide);

    const inner: TreeNode[] = [];
    if (variation.avatar === true && message.from === 'support') {
      inner.push(icon('owl', 28));
    }
    inner.push(
      text(message.text, 'body', {
        color: accented ? 'accentInk' : 'ink',
        maxLines: 4,
      }),
    );

    return card(inner, {
      layout: inner.length > 1 ? 'row' : 'stack',
      ...(inner.length > 1 ? { gap: 8, align: 'start' as const } : {}),
      fill: accented ? 'accent' : 'surface',
      radius: 16,
      padding: 12,
      width: 'fill',
      maxWidth: 75,
      role: 'bubble',
      side,
    });
  });

  return stack([title(slots.title, titleAlign), ...entries], { grow: 1, padding: 24, gap: 12 });
};

const capacity = { minUnits: 2, maxUnits: 5 } as const;

export const dialogue: RelationModule<DialogueSlots> = {
  slots: dialogueSlotsSchema,
  contract: dialogueContract,
  variants: {
    bubbles: { compose: composeBubbles, capacity },
    timeline: { compose: composeTimeline, capacity },
  },
};
