import { z } from 'zod';
import { ASSET_KEYS } from '../../assets.js';
import type { TreeContainer, TreeNode, TreeVariation } from '../tree/schema.js';

/**
 * Frame builders: the model supplies slots, the code owns the tree.
 *
 * The scale experiment showed that a blind model given the whole tree at film
 * scale breaks contracts it agreed to. Slots keep the model on content and the
 * contract on structure.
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

function titleNode(value: string, align: 'left' | 'center'): TreeNode {
  return { type: 'text', value, token: 'headline', color: 'ink', align, maxLines: 2 };
}

export function buildChat(slots: ChatSlots, variation: TreeVariation = {}): TreeNode {
  const accentSide = variation.accentSide ?? 'right';
  const titleAlign = variation.titleAlign ?? 'left';

  const bubbles: TreeNode[] = slots.messages.map((message) => {
    const side = message.from === 'client' ? 'start' : 'end';
    const accented = (side === 'start' && accentSide === 'left') || (side === 'end' && accentSide === 'right');
    const inner: TreeNode[] = [];

    if (variation.avatar === true && message.from === 'support') {
      inner.push({ type: 'icon', name: 'owl', size: 32 });
    }

    inner.push({
      type: 'text',
      value: message.text,
      token: 'body',
      color: accented ? 'accentInk' : 'ink',
      maxLines: 4,
    });

    const card: TreeContainer = {
      type: 'card',
      fill: accented ? 'accent' : 'surface',
      radius: 16,
      padding: 12,
      width: 'fit',
      maxWidth: 75,
      children: inner.length === 1 ? inner : [{ type: 'row', gap: 8, align: 'center', children: inner }],
    };

    return {
      type: 'row',
      justify: side,
      children: [card],
    };
  });

  return {
    type: 'stack',
    grow: 1,
    padding: 24,
    gap: 12,
    children: [titleNode(slots.title, titleAlign), ...bubbles],
  };
}

export function buildPushList(slots: PushListSlots): TreeNode {
  const accentIndex = slots.accentIndex ?? Math.min(slots.items.length - 1, 2);

  const cards: TreeNode[] = slots.items.map((item, index) => {
    const accented = index === accentIndex;
    const lines: TreeNode[] = [
      { type: 'text', value: item.title, token: 'card', color: accented ? 'accentInk' : 'ink', maxLines: 1 },
    ];

    if (item.note !== undefined) {
      lines.push({
        type: 'text',
        value: item.note,
        token: 'caption',
        color: accented ? 'accentInk' : 'muted',
        maxLines: 1,
      });
    }

    const textStack: TreeNode = { type: 'stack', gap: 4, grow: 1, children: lines };
    const body: TreeNode =
      item.icon === undefined
        ? textStack
        : {
            type: 'row',
            gap: 12,
            align: 'center',
            children: [
              { type: 'icon', name: item.icon, size: 44 },
              textStack,
            ],
          };

    return {
      type: 'card',
      fill: accented ? 'accent' : 'surface',
      radius: 16,
      padding: 16,
      width: 'fill',
      children: [body],
    };
  });

  const children: TreeNode[] = slots.title === undefined ? cards : [titleNode(slots.title, 'left'), ...cards];

  return { type: 'stack', grow: 1, padding: 24, gap: 12, children };
}

export function buildComparison(slots: ComparisonSlots): TreeNode {
  const card = (
    side: 'left' | 'right',
    part: { label: string; value: string },
  ): TreeNode => {
    const accented = slots.accent === side;

    return {
      type: 'card',
      fill: accented ? 'accent' : 'surface',
      radius: 20,
      padding: 16,
      gap: 8,
      width: 'fill',
      children: [
        {
          type: 'text',
          value: part.label,
          token: 'body',
          color: accented ? 'accentInk' : 'muted',
          maxLines: 1,
        },
        {
          type: 'text',
          value: part.value,
          token: 'headline',
          color: accented ? 'accentInk' : 'ink',
          maxLines: 1,
        },
      ],
    };
  };

  const row: TreeNode = {
    type: 'row',
    gap: 16,
    align: 'stretch',
    children: [card('left', slots.left), card('right', slots.right)],
  };

  return {
    type: 'stack',
    grow: 1,
    padding: 24,
    gap: 16,
    children: slots.title === undefined ? [row] : [titleNode(slots.title, 'left'), row],
  };
}
