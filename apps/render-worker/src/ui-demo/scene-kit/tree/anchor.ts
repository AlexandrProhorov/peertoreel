/**
 * Where the content block sits inside the frame.
 *
 * Anchoring belongs to the frame, not to a relation: the same table can hang
 * from the top, sit in the middle or rest on the lower third. The relation
 * builds semantics; the frame decides where the block lives. `auto` keeps the
 * relation's own vertical choice (for example, a single value centered).
 */

export const FRAME_ANCHORS = ['auto', 'top', 'middle', 'bottom'] as const;
export type FrameAnchor = (typeof FRAME_ANCHORS)[number];

/** Flex justification for the block, or `null` when the relation keeps its own. */
export function anchorJustify(anchor: FrameAnchor): 'start' | 'center' | 'end' | null {
  switch (anchor) {
    case 'middle':
      return 'center';
    case 'bottom':
      return 'end';
    case 'top':
      return 'start';
    default:
      return null;
  }
}
