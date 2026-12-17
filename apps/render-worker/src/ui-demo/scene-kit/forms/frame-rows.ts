import { row, spacer, stack } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';

/**
 * Frame rows: three equal bands, each holding at most one block.
 *
 * A block has a row, a column and a width: 3 × 3 × 3 = 27 positions. Width and
 * column are realised with weighted spacers, so no coordinates enter the tree.
 */

export const FRAME_ROW_NAMES = ['top', 'middle', 'bottom'] as const;
export const FRAME_COLUMN_NAMES = ['start', 'center', 'end'] as const;
export const FRAME_WIDTH_NAMES = ['third', 'half', 'full'] as const;

export type FrameRowName = (typeof FRAME_ROW_NAMES)[number];
export type FrameColumnName = (typeof FRAME_COLUMN_NAMES)[number];
export type FrameWidthName = (typeof FRAME_WIDTH_NAMES)[number];

export interface FrameBlock {
  readonly node: TreeNode;
  readonly row: FrameRowName;
  readonly column: FrameColumnName;
  readonly width: FrameWidthName;
}

export interface FrameRowsProps {
  readonly padding?: number;
  readonly gap?: number;
}

const fill = (grow: number): TreeNode => stack([spacer()], { grow });

/** The block wrapper owns the horizontal weight; the node keeps its own layout. */
const blockNode = (node: TreeNode, grow: number): TreeNode =>
  stack([node], { grow, justify: 'center', align: 'stretch' });

/** Weighted pieces that realise the column and width inside one row. */
export function rowPieces(block: FrameBlock): TreeNode[] {
  const { column, width, node } = block;

  if (width === 'full') return [blockNode(node, 1)];

  if (width === 'half') {
    if (column === 'center') return [fill(1), blockNode(node, 2), fill(1)];
    if (column === 'end') return [fill(2), blockNode(node, 2)];

    return [blockNode(node, 2), fill(2)];
  }

  if (column === 'center') return [fill(1), blockNode(node, 1), fill(1)];
  if (column === 'end') return [fill(2), blockNode(node, 1)];

  return [blockNode(node, 1), fill(2)];
}

export function composeRows(blocks: readonly FrameBlock[], props: FrameRowsProps = {}): TreeNode {
  const bands = FRAME_ROW_NAMES.map((name) => {
    const block = blocks.find((entry) => entry.row === name);
    const pieces = block === undefined ? [fill(1)] : rowPieces(block);

    return row(pieces, { grow: 1, align: 'stretch' });
  });

  return stack(bands, {
    grow: 1,
    padding: props.padding ?? 24,
    gap: props.gap ?? 16,
  });
}
