import { z } from 'zod';

/**
 * The spec a model returns for a frame.
 *
 * A form is a point in this space, not a named file: the model writes the axes
 * and fills the slots; the compiler validates the combination and builds the
 * tree. `feed`, `split` and `receipt` are only fixtures over this schema.
 */

export const FORM_ENTRIES = ['card', 'row'] as const;
export const FORM_ORIENTATIONS = ['vertical', 'horizontal', 'grid'] as const;
export const FORM_CONNECTIONS = ['none', 'divider', 'rail'] as const;
export const FORM_DISTRIBUTIONS = ['start', 'center', 'end', 'between'] as const;

export type FormEntry = (typeof FORM_ENTRIES)[number];
export type FormOrientation = (typeof FORM_ORIENTATIONS)[number];
export type FormConnection = (typeof FORM_CONNECTIONS)[number];
export type FormDistribution = (typeof FORM_DISTRIBUTIONS)[number];

export const formCompositionSchema = z.object({
  /** How one entry is drawn: a card with body/meta or a row with a value. */
  entry: z.enum(FORM_ENTRIES).default('card'),
  orientation: z.enum(FORM_ORIENTATIONS).default('vertical'),
  connection: z.enum(FORM_CONNECTIONS).default('none'),
  distribution: z.enum(FORM_DISTRIBUTIONS).default('start'),
  /** Only for `grid`: how many columns. */
  columns: z.number().int().min(2).max(3).optional(),
});

export type FormComposition = z.infer<typeof formCompositionSchema>;

export const formItemSchema = z.object({
  id: z.string().min(1).max(24),
  label: z.string().min(1).max(40),
  body: z.string().min(1).max(80).optional(),
  meta: z.string().min(1).max(24).optional(),
  /** Required when the entry is a row. */
  value: z.string().min(1).max(24).optional(),
});

export type FormItem = z.infer<typeof formItemSchema>;

export const formSlotsSchema = z.object({
  title: z.string().min(1).max(40).optional(),
  items: z.array(formItemSchema).min(1).max(8),
  footer: z.string().min(1).max(40).optional(),
});

export type FormSlots = z.infer<typeof formSlotsSchema>;

export const formSpecSchema = z.object({
  composition: formCompositionSchema,
  slots: formSlotsSchema,
});

export type FormSpec = z.infer<typeof formSpecSchema>;

/** Stable label of a combination, for tests, metrics and (later) history. */
export function formKey(composition: FormComposition): string {
  return [
    composition.entry,
    composition.orientation,
    composition.connection,
    composition.distribution,
    composition.columns === undefined ? '' : String(composition.columns),
  ].join('/');
}
