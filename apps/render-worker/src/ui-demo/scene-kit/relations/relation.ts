import type { z } from 'zod';
import type { UnitStyle } from '../tree/units.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';

/**
 * A relation is what a frame means, independent of how it is laid out.
 *
 * `slots` — what the director may provide; `contract` — invariants over the
 * built tree in semantic terms; `variants` — legal compositions of the same
 * meaning. A contract runs after every composition, whatever the variant.
 */

/** How many content units a variant can hold; the planner filters by it. */
export interface VariantCapacity {
  readonly minUnits: number;
  readonly maxUnits: number;
}

/**
 * Shape of a composition against the body band, which is close to a square.
 * `panel` fills it; `dense` is wide and needs a neighbour. Measured evidence
 * lives in the still report; this declaration is proven structurally in
 * `frame.spec.ts`.
 */
export type FrameShape = 'panel' | 'dense';

/** What may share a band with a form that cannot stand alone. */
export type SupportKind = 'text' | 'quote' | 'number';

export interface FrameFit {
  readonly shape: FrameShape;
  /** Empty for `panel`: it holds the band on its own. */
  readonly support: readonly SupportKind[];
}

export interface RelationVariant<S> {
  readonly compose: (slots: S, variation?: TreeVariation, unit?: UnitStyle) => TreeNode;
  readonly capacity: VariantCapacity;
  readonly fit: FrameFit;
}

export interface RelationModule<S> {
  readonly slots: z.ZodType<S>;
  readonly contract: (tree: TreeNode, variation?: TreeVariation) => string[];
  readonly variants: Record<string, RelationVariant<S>>;
}
