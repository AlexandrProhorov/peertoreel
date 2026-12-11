/**
 * Style of assembled forms. Numbers live here, never inside a spec, a fixture
 * or the compiler: the spec decides structure, this table decides look.
 */
export const FORM_STYLE = {
  framePadding: 24,
  frameGap: 12,
  /** Gap inside a composed sequence (between entries and dividers). */
  flowGap: 8,
  /** Gap inside one entry (card content or row label/value). */
  entryGap: 4,
  /** Vertical padding of a row entry, so its line box is never clipped. */
  rowPadding: 4,
  /** Gap between two sides of a horizontal composition. */
  splitGap: 16,
} as const;
