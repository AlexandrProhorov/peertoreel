import { z } from 'zod';
import { card, stack, text } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeCard, TreeVariation, TreeNode } from '../tree/schema.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitStyle } from '../tree/units.js';
import { FRAME_FITS } from './frame.js';
import type { RelationModule } from './relation.js';

/**
 * `hierarchy` — one main thing and what it includes.
 *
 * The relation asserts containment: the parts live inside the root. The contract
 * checks that every part is a descendant of the root, so a flat row of cards
 * cannot pretend to be a hierarchy.
 */

export const hierarchySlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  root: z.object({
    title: z.string().min(1).max(40),
    note: z.string().min(1).max(60).optional(),
  }),
  parts: z
    .array(
      z.object({
        title: z.string().min(1).max(40),
        note: z.string().min(1).max(60).optional(),
      }),
    )
    .min(2)
    .max(4),
});

export type HierarchySlots = z.infer<typeof hierarchySlotsSchema>;

function cardsUnder(node: TreeNode, role: 'root' | 'part'): TreeCard[] {
  const found: TreeCard[] = [];
  if (node.type === 'card' && node.role === role) found.push(node);
  if ('children' in node) {
    for (const child of node.children) found.push(...cardsUnder(child, role));
  }
  return found;
}

function rootNode(tree: TreeNode): TreeCard | undefined {
  if (tree.type === 'card' && tree.role === 'root') return tree;
  if (!('children' in tree)) return undefined;
  for (const child of tree.children) {
    const found = rootNode(child);
    if (found !== undefined) return found;
  }
  return undefined;
}

export function hierarchyContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [];

  const roots = facts.cards.filter((card) => card.role === 'root');
  const parts = facts.cards.filter((card) => card.role === 'part');
  if (roots.length !== 1) issues.push(`hierarchy needs exactly one root, got ${String(roots.length)}`);
  if (parts.length < 2 || parts.length > 4) {
    issues.push(`hierarchy needs 2–4 parts, got ${String(parts.length)}`);
  }
  if (facts.cards.length !== roots.length + parts.length) {
    issues.push('hierarchy cards must be one root and its parts');
  }
  for (const card of [...roots, ...parts]) {
    if (card.texts === 0) issues.push('every hierarchy card needs text');
    if (card.order !== undefined) issues.push('a hierarchy has no order: cards declare no order');
  }

  const root = rootNode(tree);
  if (root !== undefined && cardsUnder(root, 'part').length !== parts.length) {
    issues.push('hierarchy parts must be nested inside the root');
  }

  return issues;
}

export const composeNested = (
  slots: HierarchySlots,
  variation: TreeVariation = {},
  unit: UnitStyle = UNIT_STYLES[RELATION_UNIT],
): TreeNode => {
  const fill = variation.fill === true;
  const parts = slots.parts.map((part) =>
    card(
      [
        text(part.title, unit.label, { maxLines: 2 }),
        ...(part.note === undefined
          ? []
          : [text(part.note, unit.note, { color: 'muted', maxLines: 2 })]),
      ],
      {
        layout: 'stack',
        gap: unit.rowGap,
        padding: unit.padding,
        radius: unit.radius,
        width: 'fill',
        fill: 'surface',
        role: 'part',
      },
    ),
  );

  const root = card(
    [
      stack(
        [
          text(slots.root.title, unit.body, { color: 'accentInk', maxLines: 2 }),
          ...(slots.root.note === undefined
            ? []
            : [text(slots.root.note, unit.note, { color: 'accentInk', maxLines: 2 })]),
        ],
        { gap: unit.rowGap },
      ),
      stack(parts, { gap: unit.rowGap }),
    ],
    {
      layout: 'stack',
      gap: unit.gap,
      padding: unit.padding,
      radius: unit.radius,
      width: 'fill',
      fill: 'accent',
      role: 'root',
      ...(fill ? { grow: 1, justify: 'between' as const } : {}),
    },
  );

  return stack(
    [
      ...(slots.title === undefined
        ? []
        : [text(slots.title, unit.title, { color: 'ink', align: 'left', maxLines: 2, role: 'title' })]),
      root,
    ],
    { ...(fill ? { grow: 1 } : {}), width: 'fill', padding: unit.padding, gap: unit.gap },
  );
};

const partsCapacity = { minUnits: 2, maxUnits: 4 } as const;

export const hierarchy: RelationModule<HierarchySlots> = {
  slots: hierarchySlotsSchema,
  contract: hierarchyContract,
  variants: {
    nested: { compose: composeNested, capacity: partsCapacity, fit: FRAME_FITS.panel },
  },
};
