import { z } from 'zod';
import { ASSET_KEYS } from '../../assets.js';
import { card, grid, icon, row, stack, text, title } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeCard, TreeVariation, TreeNode } from '../tree/schema.js';
import type { RelationModule } from './relation.js';

/**
 * `set` — several equal facts.
 *
 * The relation asserts that the units are peers: order means nothing, so the
 * contract forbids `role` and `order` on a tile. The layout follows the count:
 * two tiles read as a row, four as 2×2, six as 3×2.
 */

export const setSlotsSchema = z.object({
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
    .max(6),
  accentIndex: z.number().int().min(0).max(5).optional(),
});

export type SetSlots = z.infer<typeof setSlotsSchema>;

export const SET_COUNTS = [2, 4, 6] as const;

export function setContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [];

  if (!(SET_COUNTS as readonly number[]).includes(facts.cards.length)) {
    issues.push(`set needs 2, 4 or 6 tiles, got ${String(facts.cards.length)}`);
  }
  for (const tile of facts.cards) {
    if (tile.texts === 0) issues.push('every set tile needs text');
    if (tile.role !== undefined) {
      issues.push('a set is neither a conversation nor a sequence: tiles declare no role');
    }
    if (tile.order !== undefined) {
      issues.push('a set has no order: tiles declare no order');
    }
  }

  return issues;
}

function tile(item: SetSlots['items'][number], accented: boolean): TreeCard {
  const inner: TreeNode[] = [];
  if (item.icon !== undefined) inner.push(icon(item.icon, 44));
  inner.push(
    text(item.title, 'card', {
      color: accented ? 'accentInk' : 'ink',
      maxLines: 2,
    }),
  );
  if (item.note !== undefined) {
    inner.push(
      text(item.note, 'caption', {
        color: accented ? 'accentInk' : 'muted',
        maxLines: 2,
      }),
    );
  }

  return card(inner, {
    layout: 'stack',
    gap: 8,
    padding: 16,
    radius: 16,
    fill: accented ? 'accent' : 'surface',
    width: 'fill',
  });
}

function composeWith(slots: SetSlots, columns: 1 | 2 | 3): TreeNode {
  const tiles = slots.items.map((item, index) => tile(item, index === slots.accentIndex));
  const body =
    columns === 1
      ? row(tiles, { gap: 16, align: 'stretch' })
      : grid(tiles, { columns, gap: 16 });

  return stack(slots.title === undefined ? [body] : [title(slots.title, 'left'), body], {
    grow: 1,
    padding: 24,
    gap: 16,
  });
}

export const composePair = (slots: SetSlots): TreeNode => composeWith(slots, 1);
export const composeQuad = (slots: SetSlots): TreeNode => composeWith(slots, 2);
export const composeSix = (slots: SetSlots): TreeNode => composeWith(slots, 3);

const pair = { minUnits: 2, maxUnits: 2 } as const;
const quad = { minUnits: 4, maxUnits: 4 } as const;
const six = { minUnits: 6, maxUnits: 6 } as const;

export const set: RelationModule<SetSlots> = {
  slots: setSlotsSchema,
  contract: setContract,
  variants: {
    pair: { compose: composePair, capacity: pair },
    quad: { compose: composeQuad, capacity: quad },
    six: { compose: composeSix, capacity: six },
  },
};
