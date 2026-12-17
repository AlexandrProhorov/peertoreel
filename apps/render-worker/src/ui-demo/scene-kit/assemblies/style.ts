/**
 * Numbers of assembled frames. A record names structure; this table owns look.
 * Every spacing value is a step from `SPACING`, so rhythm cannot drift.
 */
export const ASSEMBLY_STYLE = {
  framePadding: 24,
  frameGap: 12,
  /** Gap between units of a composed flow (and around a divider). */
  flowGap: 8,
  /** Gap between units of a horizontal composition. */
  splitGap: 16,
  cardPadding: 16,
  cardRadius: 8,
  /** Gap inside one card (label, body, meta). */
  cardGap: 4,
  /** Vertical padding of a row card, so its line box is never clipped. */
  rowPadding: 4,
  /** Gap between the key and the value of a row card. */
  rowGap: 8,
  iconSize: 44,
  /** A stat value is allowed two lines at display size. */
  statLines: 2,
} as const;
