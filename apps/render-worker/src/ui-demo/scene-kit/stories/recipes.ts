import {
  gallerySlotsSchema,
  pollSlotsSchema,
  pricingSlotsSchema,
  profileSlotsSchema,
  settingsSlotsSchema,
  tableSlotsSchema,
} from './schema.js';
import type { FormRecipe } from './recipe.js';

/**
 * The recipe catalogue: every list-like form is a record of blocks.
 *
 * `hero` is not here — it owns the whole scene (full-bleed poster) and is not a
 * form. Adding a form means adding a record, not a `build()` function.
 */

const settings: FormRecipe = {
  name: 'settings',
  variants: ['list'],
  slots: settingsSlotsSchema,
  sections: [{ block: 'heading' }, { block: 'rows' }],
  axis: 'vertical',
  unitScale: 'large',
  chooseUnit: (slots) => {
    const rows = settingsSlotsSchema.parse(slots).rows.length;

    return rows <= 5 ? 'xlarge' : rows <= 7 ? 'large' : 'regular';
  },
  countFrom: 'rows',
  countUnit: 'rows',
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'scale-first',
};

const table: FormRecipe = {
  name: 'table',
  variants: ['sections'],
  slots: tableSlotsSchema,
  sections: [{ block: 'heading' }, { block: 'table' }],
  gap: 12,
  axis: 'horizontal',
  unitScale: 'regular',
  chooseUnit: (slots) =>
    tableSlotsSchema.parse(slots).sections.length >= 4 ? 'compact' : 'regular',
  countFrom: 'sections',
  countUnit: 'sections',
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'count-first',
};

const gallery: FormRecipe = {
  name: 'gallery',
  variants: ['grid'],
  slots: gallerySlotsSchema,
  sections: [{ block: 'heading' }, { block: 'tiles' }],
  axis: 'horizontal',
  unitScale: 'regular',
  countFrom: 'tiles',
  countUnit: 'tiles',
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'count-first',
  rules: ['a gallery needs an even number of tiles (4 or 6)'],
};

const profile: FormRecipe = {
  name: 'profile',
  variants: ['facets'],
  slots: profileSlotsSchema,
  /* The identity card is the header: a heading would repeat the name. */
  sections: [{ block: 'identity' }, { block: 'stats' }, { block: 'rows' }],
  axis: 'vertical',
  unitScale: 'large',
  countFrom: 'rows',
  countUnit: 'rows',
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'count-first',
};

const pricing: FormRecipe = {
  name: 'pricing',
  variants: ['tiers'],
  slots: pricingSlotsSchema,
  sections: [{ block: 'heading' }, { block: 'tiers' }],
  axis: 'horizontal',
  unitScale: 'regular',
  countFrom: 'tiers',
  countUnit: 'tiers',
  placement: { width: 'full', anchor: 'auto', align: 'center' },
  fit: 'count-first',
};

const poll: FormRecipe = {
  name: 'poll',
  variants: ['bars'],
  slots: pollSlotsSchema,
  sections: [{ block: 'heading' }, { block: 'lead' }, { block: 'options' }],
  axis: 'vertical',
  unitScale: 'regular',
  countFrom: 'options',
  countUnit: 'options',
  placement: { width: 'three-quarters', anchor: 'auto', align: 'center' },
  fit: 'count-first',
};

export const RECIPES = {
  settings,
  table,
  gallery,
  profile,
  pricing,
  poll,
} satisfies Record<string, FormRecipe>;
