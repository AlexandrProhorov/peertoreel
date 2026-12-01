import { z } from 'zod';
import { ASSET_KEYS } from '../../assets.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import { card, icon, row, stack, text, title } from './blocks.js';

/**
 * Frame recipes: slots in, tree out.
 *
 * The scale experiment showed that a blind model given the whole tree at film
 * scale breaks contracts it agreed to. A recipe keeps the model on content and
 * the code on structure: a new frame is a new recipe (slots + composition from
 * layout and element blocks), not a new TSX template.
 */

export const chatSlotsSchema = z.object({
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

export const pushListSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(40),
        note: z.string().min(1).max(60).optional(),
        icon: z.enum(ASSET_KEYS).optional(),
      }),
    )
    .min(2)
    .max(4),
  accentIndex: z.number().int().min(0).max(3).optional(),
});

export const comparisonSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  left: z.object({ label: z.string().min(1).max(24), value: z.string().min(1).max(16) }),
  right: z.object({ label: z.string().min(1).max(24), value: z.string().min(1).max(16) }),
  accent: z.enum(['left', 'right']).default('right'),
});

export type ChatSlots = z.infer<typeof chatSlotsSchema>;
export type PushListSlots = z.infer<typeof pushListSlotsSchema>;
export type ComparisonSlots = z.infer<typeof comparisonSlotsSchema>;

export interface FrameRecipe<S> {
  readonly slots: z.ZodType<S>;
  readonly compose: (slots: S, variation?: TreeVariation) => TreeNode;
}

const composeChat = (slots: ChatSlots, variation: TreeVariation = {}): TreeNode => {
  const accentSide = variation.accentSide ?? 'right';
  const titleAlign = variation.titleAlign ?? 'left';

  const bubbles = slots.messages.map((message) => {
    const side = message.from === 'client' ? 'start' : 'end';
    const accented =
      (side === 'start' && accentSide === 'left') || (side === 'end' && accentSide === 'right');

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

const composePushList = (slots: PushListSlots): TreeNode => {
  const accentIndex = slots.accentIndex ?? Math.min(slots.items.length - 1, 2);

  const cards = slots.items.map((item, index) => {
    const accented = index === accentIndex;
    const lines: TreeNode[] = [
      text(item.title, 'card', {
        color: accented ? 'accentInk' : 'ink',
        maxLines: 1,
      }),
    ];

    if (item.note !== undefined) {
      lines.push(
        text(item.note, 'caption', {
          color: accented ? 'accentInk' : 'muted',
          maxLines: 1,
        }),
      );
    }

    const body = stack(lines, { gap: 4, grow: 1 });
    const inner = item.icon === undefined ? [body] : [icon(item.icon, 44), body];

    return card(inner, {
      layout: item.icon === undefined ? 'stack' : 'row',
      ...(item.icon === undefined ? {} : { gap: 12, align: 'center' as const }),
      fill: accented ? 'accent' : 'surface',
      radius: 16,
      padding: 16,
      width: 'fill',
    });
  });

  return stack(slots.title === undefined ? cards : [title(slots.title, 'left'), ...cards], {
    grow: 1,
    padding: 24,
    gap: 12,
  });
};

const composeComparison = (slots: ComparisonSlots): TreeNode => {
  const part = (
    side: 'left' | 'right',
    value: { readonly label: string; readonly value: string },
  ): TreeNode => {
    const accented = slots.accent === side;

    return card(
      [
        text(value.label, 'body', {
          color: accented ? 'accentInk' : 'muted',
          maxLines: 1,
        }),
        text(value.value, 'headline', {
          color: accented ? 'accentInk' : 'ink',
          maxLines: 1,
        }),
      ],
      {
        fill: accented ? 'accent' : 'surface',
        radius: 20,
        padding: 16,
        gap: 8,
        width: 'fill',
      },
    );
  };

  const pair = row([part('left', slots.left), part('right', slots.right)], {
    gap: 16,
    align: 'stretch',
  });

  return stack(slots.title === undefined ? [pair] : [title(slots.title, 'left'), pair], {
    grow: 1,
    padding: 24,
    gap: 16,
  });
};

/** The recipe registry: one entry per frame, all composed from the same blocks. */
export const FRAME_RECIPES = {
  chat: { slots: chatSlotsSchema, compose: composeChat } satisfies FrameRecipe<ChatSlots>,
  'push-list': { slots: pushListSlotsSchema, compose: composePushList } satisfies FrameRecipe<PushListSlots>,
  comparison: { slots: comparisonSlotsSchema, compose: composeComparison } satisfies FrameRecipe<ComparisonSlots>,
} as const;

export const buildChat = FRAME_RECIPES.chat.compose;
export const buildPushList = FRAME_RECIPES['push-list'].compose;
export const buildComparison = FRAME_RECIPES.comparison.compose;
