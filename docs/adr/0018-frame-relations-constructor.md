# ADR-0018 — Frame relations and the composition constructor

**Status:** accepted · 2026-12-02

## Context

The ui-demo scene kit (branch `refactor/scene-kit-base`) proved a coordinate-free frame tree:
layout nodes (`stack`, `row`, `grid`, `overlay`), elements (`card`, `text`, `badge`, `icon`,
`line`), one style preset, contracts checked on the built tree, and a DOM gate
(`tree-lines`/`tree-overflow`). The tree was split by responsibility on 2026-11-28: nodes are
layout or elements, the look lives in `tree/style.ts`, and a frame contract speaks semantics
(`role: bubble`, `side`, `role: title`) instead of `justify`.

What was **not** solved is the unit of selection. Frames are closed builders: `chat`,
`push-list`, `comparison`. The director picks a frame id, and one id means exactly one tree.
Every new idea costs a new template, variety is limited to slots plus three variation axes, and
the product degenerates into an album of fixed layouts. The `fact-grid` discussion
(2026-12-01) showed it: "grid of icons", "grid of numbers" and "tag cloud" each demanded a
separate frame.

Two measured facts bound the solution:

- A model given the whole tree at film scale (2026-11-28 lab) broke contracts it kept per
  scene; three informed retries did not help. Free composition cannot be the default yet.
- The 2026-11-28 split made a contract independent of a concrete layout, so several layouts can
  satisfy the same semantic contract for the first time.

R2 (2026-12-02) then exposed the limit of that claim. Three compositions of the same dialogue
passed the structural contract, but the two-column split destroyed the reply order: the viewer
could no longer tell which message follows which. So **composition variety** (the same meaning
arranged differently) and **semantic variety** (different ways to express information) are not
the same property. R2 proved the first and revealed that a relation needs a reading-order
invariant, otherwise a composition can pass every check and still lose the meaning.

One failure mode has to be closed by design: **silent loss**. Earlier slices already produced
"degraded" frames by quietly shrinking or dropping content. Structure may be repaired; meaning
may not change without a decision at a higher level.

## Decision

### D1 — The unit of selection is a relation

`Relation` is a small closed vocabulary of what a frame means:

`set`, `sequence`, `comparison`, `hierarchy`, `quantity`, `dialogue`, `quote`.

The director returns a relation plus content units, not a frame id. Existing ids stay as
aliases: `chat → dialogue`, `push-list → sequence`, `comparison → comparison`.

### D2 — A relation is slots + contract + capacity-aware variants

Each relation lives in its own module and owns:

- **slots** — the Zod schema of the content the director may provide;
- **contract** — invariants over the built tree, in semantic terms only;
- **variants** — 2–3 composition functions that turn slots into a tree from the shared blocks;
- **capacity** — how many units a variant holds: `comparison` exactly two sides, `sequence`
  3–5 steps, `set` up to six tiles, `dialogue` 2–8 messages.

Capacity is declared next to the variant, not guessed. `pick()` filters variants by capacity
before the seed chooses among the rest, so the planner never selects a layout the content does
not fit. The contract re-checks the count on the built tree.

A relation also declares **how its units are read**. For `dialogue` the invariant is semantic,
not layout-specific: replies form one sequence, the visual order is the reply order, and the
sequence is not split into independent groups. Any composition that preserves that reading is a
legal variant; a two-column split is not, even if all counts and sides match.

Order is a first-class field, not a guess. An ordered relation marks its units
(`role: 'step'`) and declares `order` 0..n−1; the contract verifies that the reading order equals
the declared order. A `set` asserts the opposite: its tiles declare neither a role nor an order,
and the contract rejects both. That is what distinguishes relations semantically rather than
visually.

Content units are **typed**, not strings with meaning implied by position:

```ts
type Unit =
  | { kind: 'text'; value: string }
  | { kind: 'number'; value: number; format: 'int' | 'currency' | 'percent' | 'months' }
  | { kind: 'icon'; name: UiAssetKey };
```

A `number` travels as a JSON number and is formatted by code. `2 500` cannot silently become
`2 000` through copy-paste or truncation; later the same typed value can be checked against the
research brief. A number is never carried as free text.

### D3 — The code owns variant choice and diversity

The variant is chosen by code from the film seed with a shuffle bag: no signature repeats
inside a window, two variants of the same relation do not run back-to-back, and a film must
cover at least K distinct signatures. The model never picks a variant; optional axes it
ignores stay code-owned (same rule as `assignVariation`).

### D4 — The preset owns the look and the readability floors

The preset is two things at once, and they do not conflict:

- **the look** — palette, radii, type scale and weights, density, the feel of spacing;
- **the floors** — `minFontSize` per token, `minLineHeight`, `minContrast` (WCAG), `minTapTarget`
  for interactive elements.

The look is free: a preset may be noisy, dense or airy. The floors are invariants: fit may not go
below them, and `ui:lint` verifies them on the rendered frame. A preset that cannot keep its own
floors at the chosen density is invalid, not a style choice. The preset is versioned; any change
to the look or the floors bumps `presetVersion` and invalidates resolved output (D5).

### D5 — Authored tree, measured data and resolved geometry are separate layers

Three concepts, even when R5 implements them in one pass:

1. **Measure** — for each element: intrinsic metrics (line boxes, line count, min/max width) from
   the actual font.
2. **Layout resolution** — geometry of the tree: boxes, positions, resolved font size and wrap
   points, derived from the measured metrics, the spacing scale, the preset and the chosen
   variant.
3. **Render** — paints the resolved geometry. It does not re-decide sizes.

The authored tree stays declarative: `scene.tree` carries layout and elements, no coordinates.
Measurement never writes into it. The derived artifact is `resolved` (`scene.resolved` or
`episode.resolved.json`) with two explicitly separated sections:

- `metrics[]` — what the measurer saw per element (font, line boxes, line breaks, intrinsic size);
- `geometry[]` — where the resolver puts each element (box, resolved font size, wrap points).

**The resolved key is not the tree hash alone.** Text size depends on the font, the preset, the
viewport and the measuring engine:

```
resolvedKey = hash({
  authoredTreeHash,
  presetId, presetVersion,
  viewport: { width, height },
  fontFamily, fontVersion,   // bundled woff2 hash, not just the name
  typographyVersion,
  measureEngineVersion,      // probe code + Chrome build
  resolvedSchemaVersion,
})
```

Any mismatch is a stale `resolved`: an explicit error or an explicit re-measure, never silent
reuse. The failure this prevents is nasty precisely because every check still passes: the tree is
unchanged, the font is updated, the old sizes "look valid", and the renderer gets numbers that no
longer hold.

One month later it must be obvious what the director meant, what the measurer saw and what the
resolver computed.

### D6 — Fit may change geometry, never meaning

The fit pass may only do:

- grow or shrink boxes within the available space;
- re-break lines;
- change the font size inside `[preset.minFontSize, preset.maxFontSize]`;
- choose one of the **pre-approved** variants of the **same** relation (approved by capacity and
  contract).

The fit pass may **not**:

- change the relation, the emphasis or the variant family;
- trim, shorten, reorder or rewrite content;
- drop a unit to make the frame fit;
- silently fall back to a generic frame.

If it does not fit, fit returns upstream:

```ts
type FitResult =
  | { status: 'ok'; resolved: ResolvedScene }
  | { status: 'needs-replan'; reason: { code: 'density' | 'capacity' | 'overflow';
      variant: string; density: number; needPx: number; havePx: number } };
```

The planner then chooses another variant or density, or explicitly asks the director for a
shorter unit (a logged attempt, never a silent trim). A frame that cannot be placed is an error
with a reason, not a degraded frame.

### D7 — Composition signature and series history

`signature(relation, topology, alignment, element mix, preset, density)` is recorded per frame.
History is **state**, not renderer memory: a table keyed by topic family, relation, variant,
signature, preset and episode id, owned by the API/DB, read by the planner. No global JSON file
of "what we have already shown" may appear inside the renderer.

## Consequences

- The director prompt lists relations, their slots and typed units; frame ids remain as
  aliases, so lab artifacts and old episodes keep parsing.
- Contracts leave the `frameIssues` switch and live in `relations/*`; `frames.ts` becomes a
  dispatcher.
- New artifacts: `resolved` next to the authored scene, keyed by tree + preset + viewport + font +
  measure engine, with `metrics[]` and `geometry[]` kept apart; render takes both.
- New tests: contract over every variant, capacity filtering, typed number formatting,
  compose determinism, no-repeat window, signature stability, `needs-replan` reasons, stale
  `resolved` key rejection and preset-version invalidation.
- Cost: measure-bake roughly doubles the probe render of a scene. Acceptable at the current
  volume (a few videos per day).
- Growth is cheap in variants (common) and expensive in relations (rare, needs an ADR note).
- `grid` stops being a frame and becomes a layout used by `set` variants.

## Alternatives

- **A — more frames.** Rejected: it is the album, and it grows linearly with ideas.
- **B — free tree in production now.** Rejected by the 2026-11-28 measurement; revisit when the
  relation contract and repair loop exist (R1–R3 are the prerequisite).
- **C — own layout solver (Yoga-like).** Deferred: gives mathematical guarantees but costs
  months and still needs font metrics; measure-bake reuses the browser as the measurer.
- **D — the model picks the variant.** Rejected: optional axes were ignored in both 2026-11-28
  runs, so variety must be code-owned.
- **E — fit trims content.** Rejected: it is the silent loss we are removing; a shorter unit is
  a director decision, recorded as its own attempt.

### Amendment 2026-12-03 — the model chooses a composition, not a tree

Alternative D rejected model-chosen variants because optional axes were ignored in both 2026-11-28
runs. R2 was reopened because that measurement covers **optional** axes inside a free tree, not an
explicit, relation-owned decision menu:

- a frame is `{ relation, slots, composition, preset }`; `composition` is a closed set of named
  values the relation declares (`orientation`, `grouping`, `connection`, `distribution`,
  `speakerHighlight`);
- **authorship, participant focus and content emphasis are three different things**: `side` is who
  wrote a reply, `speakerHighlight` makes all replies of one participant visually dominant, and
  `emphasis` marks one reply's content. In dialogue, `emphasis` is a semantic marker only for now:
  it is never drawn with colour, so a single tinted reply cannot be read as "the colour of a side".
  Motion or scale will present it in a later slice;
- presets declare capabilities (`sideAffordances`, `speakerAffordances`, `emphasisAffordances`);
  validation checks that a combination has the affordances it needs, not that a preset has a
  particular name;
- the model never emits tree nodes, coordinates, colours or font sizes;
- code validates the combination, returns typed reasons, builds the tree and runs the semantic
  contract; one retry is allowed;
- preset names are closed and owned by `style.ts`.

Orthogonal values are not enough: valid combinations must be assembled by independent **operations
over the sequence** (merge adjacent replies, choose the reading axis, insert connectors, choose the
distribution), not by a branch per combination. A new combination of existing values may not need
new code; a new value of an axis may, because the engine has to learn the operation; a new relation
always needs its own semantic model.

Acceptance adds a diversity measurement: across N ≥ 6 runs on the same content the chosen
composition must not collapse to one value; the frequency of each combination, the number of unique
signatures, validator rejections, retries, the share of combinations never chosen, and cost are
recorded. If the model still collapses, variety moves back to code (R3 shuffle-bag) and the model
keeps only the preset choice. The principle stays: variety is a property of the system, not of a
lucky prompt.

**R2 result (2026-12-03).** Six samples on one fixed dialogue: 6/6 valid, two retries (both first
attempts chose `horizontal` for four replies and were rejected by capacity), contract 3/3,
`ui:lint` 0, the third frame assembled without new code. Diversity is weak: two unique compositions
and a dominant share of 5/6; a 12-sample repeat gave 3 unique and 0.75. A three-reply dialogue, where
horizontal is legal, produced 5 unique compositions in 6 samples. The collapse is therefore partly a
property of the legal space: the two baselines occupy the natural vertical alternatives and capacity
removes horizontal for four replies. R3 (signature + shuffle-bag) still takes over variety; fit
stays with R5.

The edge-case matrix also fixed a presentation rule: a participant marker is a card edge
(`marker`), not a wrapper node. Presentation may not add tree depth; a marker that needs a row
around the plate is the wrong shape.

**R2 revision (2026-12-03).** Authorship, participant focus and content emphasis were separated:
`side` is authorship, `speakerHighlight` highlights all replies of one participant, `emphasis`
marks one reply. Content emphasis is not drawn with colour in dialogue at all; colour is the
participant channel, and motion or scale will present the point accent later. The
experiment moved to a fixed eight-reply dialogue (vertical capacity 2–8, horizontal still 2–3). The
three readings — alternating chat, grouped feed, single stream with participant focus — all came out
of the same pipeline; with A and B occupying the first two families, the model chose focus in 6/6
samples. Contract 3/3, `ui:lint` 0, 108 matrix scenes clean. The number of unique keys is not the
goal: a relation may legitimately have four or five meaningful readings. The **transcript** reading
remains a gap: it needs sections and author lines, not a merge of adjacent replies.

See `docs/workspace/research/2026-12-03-r2-dialogue-constructor/research.md`.

## Open questions (tracked, not decided)

- **Prompt steering from statistics.** Videos will eventually repeat, and a model tends to pick
  the same technique across runs (the 2026-11-21 calibration already fought this). We need
  usage metrics — relation/variant frequency, signature entropy, repeat rate over the last N
  episodes — and a policy that steers the director toward the least-used relations and
  contracts. The mechanism (prompt hints, weighted sampling, both) is open; it belongs to a
  separate slice and must not become a hidden bias.

## Slices (tracked as M3.8 in `ROADMAP.md`)

Execution order (accepted 2026-12-02): **R1 → R2 → R4 → R5 → R3 → R6 → R7**. Semantic variety is
proven before layout quality is industrialised: a perfectly measured frame that expresses the
wrong relation is still a bad frame.

- **R1** — `relations/dialogue.ts`: slots, contract, one variant (`bubbles`, the current
  `buildChat`); frame ids as aliases. Picture identical, tests green.
- **R2** (reopened 2026-12-03) — the `dialogue` composition constructor: named composition
  decisions plus a preset, with code validating the combination and building the tree. The
  order-preserving `timeline` variant and the reading-order invariant remain, but the invariant
  moves from a container heuristic to declared order. Acceptance: three frames, the third chosen by
  the model and assembled without new code. Split compositions stay outside `dialogue`; no new
  relation is named until a real frame needs it.
- **R4a** (done 2026-12-02) — `set` and `sequence`. `set` asserts equality: counts 2/4/6 pick
  row / 2×2 / 3×2, tiles declare neither role nor order. `sequence` asserts order: every step
  declares `role: 'step'` and `order`, and the contract rejects a missing, duplicated or
  displaced order. `order` becomes a first-class semantic field; `grid` renders a real frame.
- **R4b** — `comparison` as a relation, and the evaluation of `set`/`sequence`/`dialogue` on
  content that fits each relation: semantic correctness (the frame shows the declared relation),
  structural correctness (the tree passes the contract without edits or deletions), visual
  distinction (the relations read as different ways to present information), content preservation
  (every unit survives, numbers and facts unchanged).
- **R5** — measure-bake with the `resolved` layer (its key covers tree, preset, viewport, font and
  measure engine; `metrics[]`/`geometry[]` separated) and the `needs-replan` path; zero
  `tree-overflow` on 20 scenes without content changes.
- **R3** — signature + seeded shuffle-bag selection with a no-repeat window.
- **R6** — director schema on relations + typed units; series evaluation on 20–30 scenes
  (attempts, cost, distinct signatures, zero violations).
- **R7** — composition history in the DB and the metrics for steering (research; may become a
  separate ADR).
