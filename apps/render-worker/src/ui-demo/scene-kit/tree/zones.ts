import { grid, spacer } from '../frames/blocks.js';
import type { TreeNode } from './schema.js';

/**
 * The frame's 3×3 zone grid.
 *
 * A block is placed in a cell, not at a coordinate: nine positions, equal
 * thirds. Empty cells are spacers, so the frame keeps its rhythm. This is the
 * only positioning the tree knows; free coordinates stay out.
 */

export const ZONE_ROWS = ['top', 'middle', 'bottom'] as const;
export const ZONE_COLUMNS = ['start', 'center', 'end'] as const;

export type FrameZone = `${(typeof ZONE_ROWS)[number]}-${(typeof ZONE_COLUMNS)[number]}`;

/** Row-major order: top-start … bottom-end. */
export const FRAME_ZONES: readonly FrameZone[] = ZONE_ROWS.flatMap((row) =>
  ZONE_COLUMNS.map((column) => `${row}-${column}` as FrameZone),
);

export interface ZoneGridProps {
  readonly gap?: number;
  readonly padding?: number;
}

export function zoneGrid(
  cells: Partial<Record<FrameZone, TreeNode>>,
  props: ZoneGridProps = {},
): TreeNode {
  return grid(
    FRAME_ZONES.map((zone) => cells[zone] ?? spacer()),
    {
      columns: ZONE_COLUMNS.length,
      rows: ZONE_ROWS.length,
      align: 'stretch',
      grow: 1,
      ...(props.gap === undefined ? {} : { gap: props.gap }),
      ...(props.padding === undefined ? {} : { padding: props.padding }),
    },
  );
}
