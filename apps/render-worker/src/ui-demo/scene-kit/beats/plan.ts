import {
  framePlanSchema,
  thesisLineSchema,
  thesisPlanSchema,
  thesisSegmentSchema,
  type FrameBlockItem,
  type FrameDecorItem,
  type FrameItem,
  type FramePlan,
  type FrameRelationItem,
  type FrameShelf,
  type FrameThesisItem,
} from '@peertoreel/contracts';
import type { TreeNode } from '../tree/schema.js';

/**
 * A frame plan is the vertical and horizontal architecture of one frame:
 * shelves split the frame by proportion, each shelf holds up to three items
 * (thesis, block, relation call or decor). The plan never names coordinates or
 * colours; the compiler turns the resolved plan into the layout tree.
 * Plan-level schemas live in `@peertoreel/contracts`; resolved nodes stay
 * renderer-internal.
 */

export {
  framePlanSchema,
  thesisLineSchema,
  thesisPlanSchema,
  thesisSegmentSchema,
};
export type {
  FrameBlockItem,
  FrameDecorItem,
  FrameItem,
  FramePlan,
  FrameRelationItem,
  FrameShelf,
  FrameThesisItem,
  ThesisLine,
  ThesisPlan,
} from '@peertoreel/contracts';

/** A block or relation item after the detailer supplied its tree. */
export interface ResolvedNodeItem<T extends FrameItem = FrameItem> {
  readonly item: T;
  readonly node: TreeNode;
}

export type ResolvedFrameItem =
  | { readonly item: FrameThesisItem }
  | { readonly item: FrameDecorItem }
  | ResolvedNodeItem<FrameBlockItem | FrameRelationItem>;

export interface ResolvedFrameShelf {
  readonly shelf: Omit<FrameShelf, 'items'>;
  readonly items: readonly ResolvedFrameItem[];
}

export interface ResolvedFramePlan {
  readonly id: string;
  readonly themeId: FramePlan['themeId'];
  readonly thesis: FramePlan['thesis'];
  readonly shelves: readonly ResolvedFrameShelf[];
}
