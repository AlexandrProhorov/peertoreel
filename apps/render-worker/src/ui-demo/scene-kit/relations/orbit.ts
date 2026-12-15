import { z } from 'zod';
import { ASSET_KEYS } from '../../assets.js';
import { card, grid, icon, spacer, text } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import type { TreeCard, TreeVariation, TreeNode } from '../tree/schema.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitStyle } from '../tree/units.js';
import { FRAME_FITS } from './frame.js';
import type { RelationModule } from './relation.js';

/**
 * `orbit` — one central value with 3–6 satellites around it.
 *
 * The ring is a 3×3 grid without coordinates: the centre cell holds the value
 * plate, the remaining cells hold satellite cards in reading order. The model
 * never places pixels; the relation owns the arrangement.
 */

export const orbitSlotsSchema = z.object({
  center: z.object({
    value: z.string().min(1).max(16),
    label: z.string().min(1).max(24),
  }),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(24),
        note: z.string().min(1).max(24).optional(),
        icon: z.enum(ASSET_KEYS).optional(),
      }),
    )
    .min(3)
    .max(6),
});

export type OrbitSlots = z.infer<typeof orbitSlotsSchema>;

function satellite(item: OrbitSlots['items'][number], unit: UnitStyle): TreeCard {
  const inner: TreeNode[] = [];
  if (item.icon !== undefined) inner.push(icon(item.icon, unit.icon));
  inner.push(text(item.title, unit.body, { color: 'surfaceInk', weight: 700, maxLines: 2 }));
  if (item.note !== undefined) {
    inner.push(text(item.note, unit.note, { color: 'muted', maxLines: 2 }));
  }
  return card(inner, {
    fill: 'surface',
    border: true,
    radius: unit.radius,
    padding: unit.padding,
    gap: unit.rowGap,
    align: 'center',
    justify: 'center',
    width: 'fill',
  });
}

function centerPlate(slots: OrbitSlots, unit: UnitStyle): TreeCard {
  return card(
    [
      text(slots.center.value, unit.value, { color: 'accentInk', weight: 800, align: 'center' }),
      text(slots.center.label, unit.note, { color: 'accentInk', align: 'center' }),
    ],
    {
      fill: 'accent',
      radius: unit.radius,
      padding: unit.padding,
      gap: unit.rowGap,
      align: 'center',
      justify: 'center',
      width: 'fill',
      grow: 1,
      role: 'value',
    },
  );
}

/** Symmetric ring cells around the centre (grid index 4) for 3–6 satellites. */
const RING_CELLS: Record<number, readonly number[]> = {
  3: [1, 6, 8],
  4: [1, 3, 5, 7],
  5: [1, 3, 5, 7, 0],
  6: [1, 3, 5, 7, 0, 8],
};

function composeOrbit(slots: OrbitSlots, _variation: TreeVariation = {}, unit: UnitStyle = UNIT_STYLES[RELATION_UNIT]): TreeNode {
  const cells: TreeNode[] = Array.from({ length: 9 }, () => spacer());
  cells[4] = centerPlate(slots, unit);
  const ring = RING_CELLS[slots.items.length] ?? RING_CELLS[6] ?? [];
  slots.items.forEach((item, index) => {
    const cell = ring[index];
    if (cell !== undefined) cells[cell] = satellite(item, unit);
  });
  return grid(cells, { columns: 3, rows: 3, gap: unit.gap, width: 'fill', align: 'center' });
}

export function orbitContract(tree: TreeNode, _variation: TreeVariation = {}): string[] {
  const issues: string[] = [];
  const facts = factsOf(tree);
  const values = facts.cards.filter((entry) => entry.role === 'value');
  if (values.length !== 1) issues.push(`orbit needs exactly one centre value, got ${String(values.length)}`);
  if (facts.cards.length < 4 || facts.cards.length > 7) {
    issues.push(`orbit needs 3-6 satellites around the centre, got ${String(facts.cards.length - values.length)}`);
  }
  if (!values.some((value) => value.texts >= 2)) issues.push('orbit needs a centre value and label');
  return issues;
}

export const orbit: RelationModule<OrbitSlots> = {
  slots: orbitSlotsSchema,
  contract: orbitContract,
  variants: {
    ring: {
      compose: composeOrbit,
      capacity: { minUnits: 3, maxUnits: 6 },
      fit: FRAME_FITS.panel,
    },
  },
};
