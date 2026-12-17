import type { BodyLayout } from './body.js';
import type { StoryName } from './schema.js';

/**
 * Zone capacity, calibrated by the MZB matrix (`ui:lab-mzb-matrix`).
 *
 * A number here is where the browser stopped fitting, not a preference: every
 * entry has a matrix case on both sides of the limit. The engine refuses the
 * frame before rendering instead of letting a form overflow its zone.
 */

export type LayoutKey = 'single' | 'columns' | 'rows2' | 'rows3' | 'grid';

export function layoutKey(layout: BodyLayout): LayoutKey {
  if (layout.kind === 'rows') return layout.count === 2 ? 'rows2' : 'rows3';
  if (layout.kind === 'single') return 'single';

  return layout.kind;
}

const CAPACITY: Partial<Record<LayoutKey, Partial<Record<StoryName, number>>>> = {
  /** Two columns: half the width, full height. */
  columns: { settings: 8 },
  /** Two stacked wide forms: half the height. */
  rows2: { table: 2, gallery: 6 },
  /** Three stacked forms: a third of the height. */
  rows3: { settings: 4 },
  /** 2×2: a quarter of the height. */
  grid: { settings: 5 },
};

export function capacityFor(story: StoryName, layout: BodyLayout): number | undefined {
  return CAPACITY[layoutKey(layout)]?.[story];
}
