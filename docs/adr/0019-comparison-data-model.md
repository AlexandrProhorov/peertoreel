# ADR-0019 — Comparison data model and Level 1

**Status:** accepted · **Date:** 2026-12-03 · **Branch:** `feat/comparison-level1`
**Related:** ADR-0018, M3.8.4, `docs/workspace/research/2026-12-03-comparison-relation/`

## Context

`comparison` was two cards with one string value each. It could not describe N objects, M criteria,
units, direction, ranks or a baseline; the contract enforced exactly two sides. The R2 work showed
that composition must be derived from the data it expresses, not from a fixed template.

## Decision

### Data

A comparison is **N objects × M criteria** with a complete matrix:

- objects: 2–4, each with `id`, `label`, optional `note`;
- criteria: 1–4, each with a **kind**:
  - `quantitative` — number + unit + direction (`higher`/`lower`/`neutral`);
  - `ordinal` — ordered levels + direction;
  - `categorical` — a closed set of categories, equality only;
  - `boolean` — true/false, equality only;
  - `temporal` — ISO instant + direction (`earlier`/`later`/`neutral`);
- cells: one per object×criterion, typed by the criterion; no missing cells in the MVP;
- reference: at most one per criterion, by object or by value; only for quantitative/temporal.

Values are not strings. `490 ₽` is `490` with unit `₽`; `e-mail` is a category; `1-е место` is an
ordinal level. Units and direction belong to the criterion, not to a cell. Different kinds/units in
one criterion are invalid. Ratio is out of the MVP.

Derived facts — order, delta, rank, winner — are computed, never stored.

### Level 1 views

- duel — 2×1;
- table — N×M, objects as rows or criteria as rows;
- pairwise — 2×1 with an explicit relation (`<`, `>`, `=`, `≠`);
- ranking — one rankable criterion (quantitative/ordinal/temporal with direction); ties share a rank;
- text delta — quantitative/temporal with a reference; no geometry yet.

### Level 2 (implemented 2026-12-03)

- `TreeBar` is a semantic length: `ratio` 0..1 and an optional `referenceRatio`; the renderer turns
  them into a track, a fill and a marker. It is not a coordinate.
- `valueEncoding: 'text' | 'bar'`; bars apply only to quantitative criteria. Ordinal, categorical
  and boolean criteria stay text; temporal bars are not part of Level 2.
- The scale is shared per criterion: min/max across objects plus the reference; the header shows the
  range. Different criteria/units never share a scale.
- The reference is a marker on the track; the delta remains text with a signed direction.
- Ranking bars align only with a fixed object column (25%); otherwise tracks start at different
  x positions and the lengths are not comparable.

### Level 3 (implemented 2026-12-03)

- `TreePlot` is a semantic trade-off element: two quantitative axes (`label`, `min`, `max`, `unit`),
  2–6 labelled points with raw `x`/`y`, and optional quadrant thresholds.
- Normalised coordinates live **inside the plot only**. Cards still have no `x`/`y`; the plot is not
  a layout escape, it is a data-driven element that knows how to map two axes.
- The `tradeoff` view needs two quantitative criteria; `xBy`/`yBy` are required when more than two
  quantitative criteria exist. `quadrants: 'mid'` draws mid-range thresholds.
- The contract checks one plot, 2–6 unique labelled points and axis labels; the N×M cell contract
  does not apply to a plot tree.
- Point insets keep min/max points off the frame edge; labels flip above/below near the edges.

### Tree semantics

Comparison cards carry `role: 'object' | 'criterion' | 'cell'`. The contract counts objects,
criteria and cells, requires `cells = objects × criteria`, and checks contiguous order on objects
and criteria. The slots schema owns completeness, typing and references.

## Consequences

- `relations/comparison.ts` is rewritten around N×M; the legacy `comparison` frame recipe in
  `frames/build.ts` keeps its own two-card schema until the frame path is retired.
- The laboratory prompt now asks for objects/criteria/cells instead of left/right; old comparison
  plans are not replayable.
- A 2×4 table has five columns and its headers wrap; the transposed orientation is the readable
  choice for many criteria. Bars and a shared axis are the next step, not a workaround.
- Colour is not used as a magnitude channel in Level 1; a matrix/heatmap needs its own decision.

## Alternatives

- **Keep strings and two sides.** Rejected: no units, no ranking basis, no N×M.
- **Extend the two-side card with more fields.** Rejected: criteria are a matrix, not a row.
- **Ship bars/axes in the first slice.** Deferred: the data model is ready, but the visual
  primitive and measurement are a separate capability.
- **Allow missing cells.** Rejected for MVP: a missing value must be an explicit decision, not a
  silent hole.
- **Rank categories.** Rejected: categorical/boolean have no order; ranking needs direction or an
  ordinal level.

## Slices

1. **Level 1 (done 2026-12-03):** schema, duel/table/pairwise/ranking, text delta, contract, demo
   and tests.
2. **Level 2 (done 2026-12-03):** `TreeBar`, shared per-criterion scale, reference marker, ranking
   bars; 9 demo frames, `ui:lint` 0.
3. **Level 3 (done 2026-12-03):** `TreePlot`, trade-off view, two quantitative axes and mid-range
   quadrants; normalised coordinates stay inside the plot, cards remain coordinate-free. 10 demo
   frames, `ui:lint` 0.
