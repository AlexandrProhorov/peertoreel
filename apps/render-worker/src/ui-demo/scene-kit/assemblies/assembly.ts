import { z } from 'zod';
import { COMPOSITION_AXES } from '../forms/composition.js';
import { DEFAULT_UNIT_FORMS, FOCAL_UNIT_FORMS } from './unit-forms.js';
import { MATERIAL_NAMES } from './material.js';

/**
 * An assembly is a record, not a module and not a catalogue entry.
 *
 * A model (or code) writes the record: which material it composes, how the units
 * flow, which unit form is the default and which one unit is focal. The compiler
 * accepts any record that passes this schema; there is no list of allowed names.
 */

export const assemblySpecSchema = z.object({
  material: z.enum(MATERIAL_NAMES),
  orientation: z.enum(COMPOSITION_AXES.orientation),
  connection: z.enum(COMPOSITION_AXES.connection).default('none'),
  distribution: z.enum(COMPOSITION_AXES.distribution).default('start'),
  /** Only for `grid`; required there. */
  columns: z.number().int().min(2).max(3).optional(),
  /** Unit form drawn for every unit that is not the focal one. */
  defaultForm: z.enum(DEFAULT_UNIT_FORMS).default('entry'),
  /** The one focal unit: a number or an accent plate. */
  focal: z.object({
    index: z.number().int().min(0).max(5),
    form: z.enum(FOCAL_UNIT_FORMS),
  }),
  /** Ordered materials may number their units. */
  numbered: z.boolean().optional(),
});

export type AssemblySpec = z.infer<typeof assemblySpecSchema>;

/** Stable label of a record for tests, metrics and history. */
export function assemblyKey(spec: AssemblySpec, count: number): string {
  return [
    spec.material,
    spec.orientation,
    spec.connection,
    spec.distribution,
    spec.columns === undefined ? '' : String(spec.columns),
    spec.defaultForm,
    `${spec.focal.form}@${String(spec.focal.index)}`,
    spec.numbered === true ? 'numbered' : '',
    String(count),
  ].join('/');
}
