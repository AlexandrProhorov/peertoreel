import {
  framePlanSchema,
  frameShelfSchema,
  thesisLineSchema,
  thesisPlanSchema,
  thesisSegmentSchema,
} from '@peertoreel/contracts';
import type {
  FrameBand,
  FrameBlockItem,
  FrameCompositeItem,
  FrameDecorItem,
  FrameItem,
  FramePlan,
  FrameRelationItem,
  FrameShelf,
  FrameTextItem,
  FrameThesisItem,
  FrameUiItem,
} from '@peertoreel/contracts';
import type { TreeNode } from '../tree/schema.js';

/**
 * A frame plan is the vertical architecture of one frame inside the fixed
 * 3/10/3 bands: header (thesis + optional decor), free body shelves, footer
 * (anchor/summary/decor). The plan never names coordinates or colours; the
 * compiler turns the resolved plan into the layout tree. Plan-level schemas
 * live in `@peertoreel/contracts`; resolved nodes stay renderer-internal.
 */

export {
  framePlanSchema,
  frameShelfSchema,
  thesisLineSchema,
  thesisPlanSchema,
  thesisSegmentSchema,
};
export type {
  CompositeNode,
  FrameBand,
  FrameBlockItem,
  FrameCompositeItem,
  FrameDecorItem,
  FrameItem,
  FramePlan,
  FrameRelationItem,
  FrameShelf,
  FrameTextItem,
  FrameThesisItem,
  FrameUiItem,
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
  | { readonly item: FrameTextItem }
  | { readonly item: FrameDecorItem }
  | ResolvedNodeItem<FrameBlockItem | FrameRelationItem | FrameCompositeItem | FrameUiItem>;

export interface ResolvedFrameShelf {
  readonly shelf: Omit<FrameShelf, 'items'>;
  readonly items: readonly ResolvedFrameItem[];
}

export interface ResolvedFrameBand {
  readonly band: Omit<FrameBand, 'items'>;
  readonly items: readonly ResolvedFrameItem[];
}

export interface ResolvedFramePlan {
  readonly id: string;
  readonly themeId: FramePlan['themeId'];
  readonly thesis: FramePlan['thesis'];
  readonly header: ResolvedFrameBand;
  readonly body: readonly ResolvedFrameShelf[];
  readonly footer: ResolvedFrameBand;
}
