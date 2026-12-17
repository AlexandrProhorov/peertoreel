import type { IconScale, TreeToken } from './schema.js';

/**
 * Unit scale: how large one row, tile or plate is inside a frame band. Width is
 * a separate axis; a large unit at 75% width reads differently from a small unit
 * at 100%. The compiler owns this choice; the model never picks a pixel size.
 *
 * One ladder for both layers: stories read `body`/`caption`/`emoji`, relations
 * read `title`/`label`/`note`/`icon`/`radius`. A field added here is a step, not
 * a per-relation exception.
 */

export const UNIT_SCALES = ['compact', 'regular', 'large', 'xlarge'] as const;
export type UnitScale = (typeof UNIT_SCALES)[number];

export interface UnitStyle {
  /** Primary copy inside a tile, cell or step. */
  readonly body: TreeToken;
  /** One step below `body`: part labels, criterion names. */
  readonly label: TreeToken;
  /** Secondary copy: notes and deltas. */
  readonly note: TreeToken;
  /** The headline of a whole number plate. */
  readonly value: TreeToken;
  /** A relation's own title, when it has one. */
  readonly title: TreeToken;
  readonly icon: IconScale;
  readonly emoji: number;
  readonly padding: number;
  readonly gap: number;
  readonly rowGap: number;
  readonly radius: number;
  /** Story captions keep their own token, so stories do not shift with this table. */
  readonly caption: TreeToken;
}

export const UNIT_STYLES: Record<UnitScale, UnitStyle> = {
  compact: {
    body: 'body',
    label: 'caption',
    note: 'caption',
    value: 'display',
    title: 'card',
    icon: 'compact',
    emoji: 28,
    padding: 12,
    gap: 8,
    rowGap: 4,
    radius: 8,
    caption: 'caption',
  },
  regular: {
    body: 'body',
    label: 'caption',
    note: 'caption',
    value: 'display',
    title: 'headline',
    icon: 'regular',
    emoji: 36,
    padding: 16,
    gap: 12,
    rowGap: 8,
    radius: 16,
    caption: 'caption',
  },
  large: {
    body: 'card',
    label: 'body',
    note: 'caption',
    value: 'display',
    title: 'headline',
    icon: 'large',
    emoji: 40,
    padding: 24,
    gap: 16,
    rowGap: 8,
    radius: 20,
    caption: 'caption',
  },
  xlarge: {
    body: 'headline',
    label: 'card',
    note: 'body',
    value: 'poster',
    title: 'display',
    icon: 'xlarge',
    emoji: 56,
    padding: 32,
    gap: 24,
    rowGap: 12,
    radius: 24,
    caption: 'caption',
  },
};

/** Relations compose at `large` unless the frame band says otherwise. */
export const RELATION_UNIT: UnitScale = 'large';
