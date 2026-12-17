import { comparison } from './comparison.js';
import { dialogue } from './dialogue.js';
import { hierarchy } from './hierarchy.js';
import { orbit } from './orbit.js';
import { quantity } from './quantity.js';
import { sequence } from './sequence.js';
import { set } from './set.js';
import type { FrameFit, FrameShape } from './relation.js';
import type { TreeVariation, TreeNode } from '../tree/schema.js';
import { treeNodeSchema } from '../tree/schema.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitScale, type UnitStyle } from '../tree/units.js';

/**
 * Every relation in one table, so a frame can carry a relation as a form.
 *
 * The frame owns bands and zones; this registry only turns
 * `relation + variant + slots` into a tree and says how that tree sits in the
 * band. A variant that cannot hold the band alone must be composed with a
 * neighbour — the frame decides, not the model.
 */

export const RELATIONS = {
  orbit,
  set,
  sequence,
  hierarchy,
  quantity,
  comparison,
  dialogue,
} as const;

export type RelationId = keyof typeof RELATIONS;

export const RELATION_IDS = Object.keys(RELATIONS) as [RelationId, ...RelationId[]];

export interface RelationFormRequest {
  readonly relation: RelationId;
  readonly variant: string;
  readonly slots: unknown;
  readonly unit?: UnitScale;
  readonly orientation?: TreeVariation['orientation'];
}

export class RelationSpecError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RelationSpecError';
  }
}

export interface BuiltRelation {
  readonly tree: TreeNode;
  readonly fit: FrameFit;
  readonly unitScale: UnitScale;
  readonly key: string;
  readonly count: number;
}

const countOf = (slots: unknown): number => {
  if (typeof slots !== 'object' || slots === null) return 0;

  const record = slots as Record<string, unknown>;
  for (const field of ['items', 'steps', 'parts', 'messages', 'objects']) {
    const value = record[field];
    if (Array.isArray(value)) return value.length;
  }

  return 1;
};

export function composeRelation(
  request: RelationFormRequest,
  unitScale: UnitScale = request.unit ?? RELATION_UNIT,
  fill = false,
): BuiltRelation {
  const module = RELATIONS[request.relation];
  const variant = module.variants[request.variant];

  if (variant === undefined) {
    throw new RelationSpecError(
      `unknown variant ${request.variant} for ${request.relation}; legal: ${Object.keys(module.variants).join(', ')}`,
    );
  }

  const parsed = module.slots.safeParse(request.slots);
  if (!parsed.success) {
    throw new RelationSpecError(
      `${request.relation}/${request.variant}: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
        .join(', ')}`,
    );
  }

  const unit: UnitStyle = UNIT_STYLES[unitScale];
  const variation: TreeVariation = {
    ...(request.orientation === undefined ? {} : { orientation: request.orientation }),
    ...(fill ? { fill: true } : {}),
  };
  const tree = variant.compose(parsed.data as never, variation, unit);
  const contract = module.contract(tree, variation);

  if (contract.length > 0) {
    throw new RelationSpecError(`${request.relation}/${request.variant}: ${contract.join('; ')}`);
  }

  /* Slots allow more copy than a token does (note ≤ 60, caption ≤ 40): the tree
     is the last word, so a request that builds an invalid tree is a refusal. */
  const treeCheck = treeNodeSchema.safeParse(tree);
  if (!treeCheck.success) {
    throw new RelationSpecError(
      `${request.relation}/${request.variant}: ${treeCheck.error.issues
        .map((issue) => issue.message)
        .join('; ')}`,
    );
  }

  return {
    tree,
    fit: variant.fit,
    unitScale,
    key: `relation/${request.relation}/${request.variant}/${unitScale}/${String(countOf(parsed.data))}`,
    count: countOf(parsed.data),
  };
}

/** Shape check for the planner: a wide form needs a neighbour, and not a stretch. */
export const needsSupport = (shape: FrameShape): boolean => shape !== 'panel';
