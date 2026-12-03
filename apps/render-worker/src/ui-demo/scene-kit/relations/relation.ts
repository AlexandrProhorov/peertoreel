import type { z } from 'zod';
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

export interface RelationVariant<S> {
  readonly compose: (slots: S, variation?: TreeVariation) => TreeNode;
  readonly capacity: VariantCapacity;
}

export interface RelationModule<S> {
  readonly slots: z.ZodType<S>;
  readonly contract: (tree: TreeNode, variation?: TreeVariation) => string[];
  readonly variants: Record<string, RelationVariant<S>>;
}
