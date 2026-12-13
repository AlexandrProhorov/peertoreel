import { grid, row, stack } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import { UNIT_SCALES, type UnitScale } from '../tree/units.js';

/**
 * The body layout: how 1–4 forms share the body zone.
 *
 * The layout is chosen by the engine from the form count and the form axis,
 * never by the generator. Zones are equal and proportional; a form keeps its
 * natural size and is centred inside its zone. Filling the band (instead of
 * shrinking zones to content) leaves the gaps between blocks readable — a
 * compact group reads as one dense slab with no air between the forms.
 */

export type FormAxis = 'vertical' | 'horizontal';

export type BodyLayout =
  | { readonly kind: 'single' }
  | { readonly kind: 'columns' }
  | { readonly kind: 'rows'; readonly count: 2 | 3 }
  | { readonly kind: 'grid' };

export function bodyLayoutFor(count: number, axis: FormAxis): BodyLayout {
  if (count <= 1) return { kind: 'single' };
  if (count === 2) return axis === 'vertical' ? { kind: 'columns' } : { kind: 'rows', count: 2 };
  if (count === 3) return { kind: 'rows', count: 3 };

  return { kind: 'grid' };
}

/** How many unit steps down a zone costs: half body −1, quarter body −2. */
export function stepsFor(layout: BodyLayout): number {
  if (layout.kind === 'single') return 0;
  if (layout.kind === 'grid') return 2;
  // A column is half the width: two texts in one row compete for it, so a
  // column costs one more step than a row of the same height.
  if (layout.kind === 'columns') return 2;
  // Three rows are a third of the body: the matrix shows one step is not enough
  // (3 rows on `large` overflow the band), so a third costs a quarter's step.
  if (layout.kind === 'rows' && layout.count === 3) return 2;

  return 1;
}

export function stepDown(unit: UnitScale, steps: number): UnitScale {
  const index = UNIT_SCALES.indexOf(unit);

  return UNIT_SCALES[Math.max(0, index - steps)] ?? 'compact';
}

/**
 * A form keeps its natural size inside a zone: `shrink: 0` makes a capacity
 * problem visible as overflow instead of silently clipping the text.
 */
const natural = (form: TreeNode): TreeNode => {
  if (
    form.type === 'stack' ||
    form.type === 'row' ||
    form.type === 'grid' ||
    form.type === 'overlay' ||
    form.type === 'card' ||
    form.type === 'portal'
  ) {
    return { ...form, shrink: 0 };
  }

  return stack([form], { shrink: 0, justify: 'center', align: 'center' });
};

const zone = (form: TreeNode): TreeNode =>
  stack([natural(form)], { grow: 1, width: 'fill', justify: 'center', align: 'center' });

export function buildBody(forms: readonly TreeNode[], layout: BodyLayout): TreeNode {
  const [only] = forms;

  if (layout.kind === 'single') {
    if (only === undefined) throw new Error('the single layout needs one form');

    return natural(only);
  }

  const zones = forms.map(zone);

  if (layout.kind === 'columns') {
    return row(zones, { gap: 16, align: 'stretch', width: 'fill', grow: 1 });
  }

  if (layout.kind === 'grid') {
    return grid(zones, {
      columns: 2,
      rows: 2,
      gap: 16,
      align: 'stretch',
      width: 'fill',
      grow: 1,
    });
  }

  return stack(zones, { gap: 16, width: 'fill', grow: 1 });
}
