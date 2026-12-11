import { z } from 'zod';
import type { UiAssetKey } from '../../assets.js';
import { SET_COUNTS, setContract, setSlotsSchema } from '../relations/set.js';
import { sequenceContract, sequenceSlotsSchema } from '../relations/sequence.js';
import type { TreeNode } from '../tree/schema.js';

/**
 * Materials: meaning without a look.
 *
 * `set` says the units are peers, `sequence` says their order is the message.
 * The unit shape is taken from the existing relations (title/note/icon) and
 * widened with an optional `meta`; the relation renderers stay untouched.
 *
 * A material owns only slots, capacity and a contract. How the units are laid
 * out is the assembly record's decision, written by a model or by code.
 */

export const MATERIAL_NAMES = ['set', 'sequence'] as const;
export type MaterialName = (typeof MATERIAL_NAMES)[number];

const metaSchema = z.string().min(1).max(24).optional();

const setUnitSchema = setSlotsSchema.shape.items.element.extend({ meta: metaSchema });
const sequenceUnitSchema = sequenceSlotsSchema.shape.steps.element.extend({ meta: metaSchema });

export const setMaterialSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  footer: z.string().min(1).max(40).optional(),
  items: z.array(setUnitSchema).min(2).max(6),
});

export const sequenceMaterialSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  footer: z.string().min(1).max(40).optional(),
  items: z.array(sequenceUnitSchema).min(3).max(5),
});

export type SetMaterialSlots = z.infer<typeof setMaterialSlotsSchema>;
export type SequenceMaterialSlots = z.infer<typeof sequenceMaterialSlotsSchema>;
export type MaterialSlots = SetMaterialSlots | SequenceMaterialSlots;

/** One unit of any material: a label, an optional fact/value and an optional note. */
export interface MaterialUnit {
  readonly title: string;
  readonly note?: string;
  readonly meta?: string;
  readonly icon?: UiAssetKey;
}

export interface MaterialDefinition {
  readonly name: MaterialName;
  /** `equal` — no order; `ordered` — the reading order is the meaning. */
  readonly reading: 'equal' | 'ordered';
  readonly counts: readonly number[];
  readonly slots: z.ZodType<MaterialSlots>;
  readonly units: (slots: MaterialSlots) => readonly MaterialUnit[];
  readonly contract: (tree: TreeNode) => string[];
  /** Cards of an ordered material declare their position. */
  readonly role?: 'step';
}

export const MATERIALS: Record<MaterialName, MaterialDefinition> = {
  set: {
    name: 'set',
    reading: 'equal',
    counts: SET_COUNTS,
    slots: setMaterialSlotsSchema,
    units: (slots) => [...slots.items],
    contract: (tree) => setContract(tree),
  },
  sequence: {
    name: 'sequence',
    reading: 'ordered',
    counts: [3, 4, 5],
    slots: sequenceMaterialSlotsSchema,
    units: (slots) => [...slots.items],
    contract: (tree) => sequenceContract(tree),
    role: 'step',
  },
};

/** Human label for an error: `2, 4 or 6`. */
export function countsLabel(counts: readonly number[]): string {
  if (counts.length === 0) return '';
  if (counts.length === 1) return String(counts[0]);

  return `${counts.slice(0, -1).join(', ')} or ${String(counts[counts.length - 1])}`;
}
