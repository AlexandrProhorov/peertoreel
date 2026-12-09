import type { TreeToken } from '../tree/schema.js';

/**
 * Unit scale: how large one row/tile is inside a story. Width is a separate
 * frame axis; a large unit at 75% width reads differently from a small unit at
 * 100%. The compiler owns this choice; the model never picks a pixel size.
 */

export const UNIT_SCALES = ['compact', 'regular', 'large', 'xlarge'] as const;
export type UnitScale = (typeof UNIT_SCALES)[number];

export interface UnitStyle {
  readonly body: TreeToken;
  readonly caption: TreeToken;
  readonly emoji: number;
  readonly padding: number;
  readonly gap: number;
  readonly rowGap: number;
}

export const UNIT_STYLES: Record<UnitScale, UnitStyle> = {
  compact: { body: 'body', caption: 'caption', emoji: 28, padding: 12, gap: 8, rowGap: 4 },
  regular: { body: 'body', caption: 'caption', emoji: 36, padding: 16, gap: 12, rowGap: 8 },
  large: { body: 'card', caption: 'caption', emoji: 40, padding: 24, gap: 16, rowGap: 8 },
  xlarge: { body: 'headline', caption: 'caption', emoji: 56, padding: 32, gap: 24, rowGap: 8 },
};
