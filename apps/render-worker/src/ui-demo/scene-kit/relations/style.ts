/**
 * Style of the `comparison` relation, as data.
 *
 * The relation builds semantics only: objects, criteria, cells, bars and a plot.
 * Every padding, radius, gap and fill comes from a named preset here, so a new
 * look is a new preset, not a new composition. A preset may change how a
 * surface looks, never whether a value, a bar or a reference marker exists.
 */

export const COMPARISON_PRESET_IDS = ['plate', 'plain'] as const;
export type ComparisonPresetId = (typeof COMPARISON_PRESET_IDS)[number];

/** Visual treatments a preset can paint; capabilities are declared, not inferred. */
export type ComparisonAffordance = 'plate' | 'bars' | 'plot';

export interface ComparisonPreset {
  readonly id: ComparisonPresetId;
  /** `true` paints cell surfaces; `false` keeps the grid without plates. */
  readonly plate: boolean;
  /** `true` paints object/criterion header surfaces. */
  readonly headerPlate: boolean;
  readonly objectPadding: number;
  readonly objectGap: number;
  readonly cellPadding: number;
  readonly cellRadius: number;
  readonly cellGap: number;
  /** Gap between table rows and inside a stacked column. */
  readonly rowGap: number;
  /** Gap between groups inside a view (header → body). */
  readonly groupGap: number;
  /** Gap between the two sides of a split view. */
  readonly splitGap: number;
  /** Outer padding of the frame. */
  readonly framePadding: number;
  readonly density: 'compact' | 'comfortable';
  readonly affordances: readonly ComparisonAffordance[];
}

export const COMPARISON_PRESETS = {
  plate: {
    id: 'plate',
    plate: true,
    headerPlate: false,
    objectPadding: 4,
    objectGap: 4,
    cellPadding: 8,
    cellRadius: 8,
    cellGap: 4,
    rowGap: 8,
    groupGap: 12,
    splitGap: 16,
    framePadding: 24,
    density: 'comfortable',
    affordances: ['plate', 'bars', 'plot'],
  },
  plain: {
    id: 'plain',
    plate: false,
    headerPlate: false,
    objectPadding: 4,
    objectGap: 8,
    cellPadding: 12,
    cellRadius: 0,
    cellGap: 8,
    rowGap: 12,
    groupGap: 16,
    splitGap: 16,
    framePadding: 24,
    density: 'comfortable',
    affordances: ['bars', 'plot'],
  },
} as const satisfies Record<ComparisonPresetId, ComparisonPreset>;
