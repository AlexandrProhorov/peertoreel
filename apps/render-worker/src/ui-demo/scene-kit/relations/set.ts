import { z } from 'zod';
import { ASSET_KEYS } from '../../assets.js';
import { card, grid, icon, row, stack, text } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeCard, TreeVariation, TreeNode } from '../tree/schema.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitStyle } from '../tree/units.js';
import { FRAME_FITS } from './frame.js';
import type { RelationModule } from './relation.js';

/**
 * `set` — several equal facts.
 *
 * The relation asserts that the units are peers: order means nothing, so the
 * contract forbids `role` and `order` on a tile. The layout follows the count,
 * and the variation may turn the same tiles into a list: four peers in a 2×2
 * grid leave the band half empty, four list rows fill it without stretching.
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

const copyColors = (accented: boolean): { title: 'accentInk' | 'ink'; note: 'accentInk' | 'muted' } =>
  accented ? { title: 'accentInk', note: 'accentInk' } : { title: 'ink', note: 'muted' };

function tileCopy(item: SetSlots['items'][number], accented: boolean, unit: UnitStyle): TreeNode[] {
  const colors = copyColors(accented);
  const copy: TreeNode[] = [text(item.title, unit.body, { color: colors.title, maxLines: 2 })];
  if (item.note !== undefined) {
    copy.push(text(item.note, unit.note, { color: colors.note, maxLines: 2 }));
  }

  return copy;
}

/** One tile of a grid: icon above copy, natural height. */
function gridTile(item: SetSlots['items'][number], accented: boolean, unit: UnitStyle): TreeCard {
  const inner: TreeNode[] = [];
  if (item.icon !== undefined) inner.push(icon(item.icon, unit.icon));
  inner.push(...tileCopy(item, accented, unit));

  return card(inner, {
    layout: 'stack',
    gap: unit.rowGap,
    padding: unit.padding,
    radius: unit.radius,
    fill: accented ? 'accent' : 'surface',
    width: 'fill',
  });
}

/**
 * One row of a list: icon beside copy, and the row takes an equal share of the
 * band. A tile is a label and may not be stretched; a row is a surface that
 * holds a label, so it may.
 */
function listRow(item: SetSlots['items'][number], accented: boolean, unit: UnitStyle): TreeCard {
  const inner: TreeNode[] = [];
  if (item.icon !== undefined) inner.push(icon(item.icon, unit.icon));
  inner.push(stack(tileCopy(item, accented, unit), { gap: unit.rowGap }));

  return card(inner, {
    layout: 'row',
    gap: unit.gap,
    align: 'center',
    padding: unit.padding,
    radius: unit.radius,
    fill: accented ? 'accent' : 'surface',
    width: 'fill',
    grow: 1,
  });
}

function composeWith(
  slots: SetSlots,
  columns: 1 | 2 | 3,
  unit: UnitStyle,
  orientation: TreeVariation['orientation'],
  fill: boolean,
): TreeNode {
  const asList = orientation === 'vertical';
  const tiles = slots.items.map((item, index) => {
    const accented = index === slots.accentIndex;

    return asList ? listRow(item, accented, unit) : gridTile(item, accented, unit);
  });

  const body = asList
    ? stack(tiles, { gap: unit.gap, width: 'fill', grow: 1 })
    : columns === 1
      ? row(tiles, { gap: unit.gap, align: 'stretch' })
      : grid(tiles, { columns, gap: unit.gap });

  return stack(
    [
      ...(slots.title === undefined
        ? []
        : [text(slots.title, unit.title, { color: 'ink', align: 'left', maxLines: 2, role: 'title' })]),
      body,
    ],
    { ...(fill ? { grow: 1 } : {}), width: 'fill', padding: unit.padding, gap: unit.gap },
  );
}

const withUnit = (
  columns: 1 | 2 | 3,
): ((slots: SetSlots, variation?: TreeVariation, unit?: UnitStyle) => TreeNode) =>
  (slots, variation = {}, unit = UNIT_STYLES[RELATION_UNIT]) =>
    composeWith(slots, columns, unit, variation.orientation, variation.fill === true);

export const composePair = withUnit(1);
export const composeQuad = withUnit(2);
export const composeSix = withUnit(3);

const pair = { minUnits: 2, maxUnits: 2 } as const;
const quad = { minUnits: 4, maxUnits: 4 } as const;
const six = { minUnits: 6, maxUnits: 6 } as const;

export const set: RelationModule<SetSlots> = {
  slots: setSlotsSchema,
  contract: setContract,
  variants: {
    pair: { compose: composePair, capacity: pair, fit: FRAME_FITS.dense },
    quad: { compose: composeQuad, capacity: quad, fit: FRAME_FITS.dense },
    six: { compose: composeSix, capacity: six, fit: FRAME_FITS.dense },
  },
};
