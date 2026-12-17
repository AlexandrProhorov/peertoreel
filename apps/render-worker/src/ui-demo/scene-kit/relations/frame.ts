import type { TreeNode } from '../tree/schema.js';
import type { FrameFit, FrameShape } from './relation.js';

/**
 * How a composition sits in the body band.
 *
 * The band is close to a square (1016 × ~1140 px on a 1080×1920 frame), so a
 * tree whose first level is a grid or a row reads as a slab in the middle of the
 * frame. The check here is structural, not optical: the measured aspect lives in
 * the still report, the shape is the part a unit test can hold.
 *
 * Two classes only: `panel` holds the band alone, `dense` needs a neighbour.
 * A three-way split (panel/dense/strip) described the measurements but not the
 * decision — the decision is binary.
 */

const isWide = (node: TreeNode): boolean => node.type === 'grid' || node.type === 'row';

/** Shape of the built tree, judged by the level the band actually sees. */
export function frameShape(tree: TreeNode): FrameShape {
  if (isWide(tree)) return 'dense';

  for (const child of 'children' in tree ? tree.children : []) {
    if (isWide(child)) return 'dense';
  }

  return 'panel';
}

/** A form that cannot hold the band alone gets one neighbour, never a stretch. */
export const FRAME_FITS: Record<FrameShape, FrameFit> = {
  panel: { shape: 'panel', support: [] },
  dense: { shape: 'dense', support: ['text'] },
};

export const frameFit = (tree: TreeNode): FrameFit => FRAME_FITS[frameShape(tree)];
