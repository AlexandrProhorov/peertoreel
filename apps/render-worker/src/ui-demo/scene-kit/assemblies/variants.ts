import { COMPOSITION_AXES } from '../forms/composition.js';
import type { AssemblySpec } from './assembly.js';
import { planAssembly } from './compile.js';
import { MATERIALS, type MaterialName, type MaterialSlots } from './material.js';
import { DEFAULT_UNIT_FORMS, FOCAL_UNIT_FORMS } from './unit-forms.js';

/**
 * Legal assembly variants for one material and one content.
 *
 * The generator enumerates the record space and keeps only what the compiler
 * accepts; there is no catalogue. `visualKey` drops axes that do not change a
 * frame at natural size, so the series does not count the same picture twice.
 */

const VERTICAL_CONNECTIONS = COMPOSITION_AXES.connection;
const HORIZONTAL_CONNECTIONS = ['none'] as const;
const GRID_CONNECTIONS = ['none'] as const;
const DISTRIBUTIONS = COMPOSITION_AXES.distribution;
const GRID_DISTRIBUTIONS = ['start'] as const;

/** A stable key of what a viewer can actually see. */
export function visualKey(spec: AssemblySpec): string {
  return [
    spec.orientation,
    spec.connection,
    spec.columns === undefined ? '' : String(spec.columns),
    spec.defaultForm,
    `${spec.focal.form}@${String(spec.focal.index)}`,
    spec.numbered === true ? 'numbered' : '',
    // In a vertical stack with natural height the distribution has no free
    // space to distribute; only a horizontal composition shows it.
    spec.orientation === 'horizontal' ? spec.distribution : '',
  ].join('/');
}

interface Dimensions {
  readonly orientations: readonly AssemblySpec['orientation'][];
  readonly columns: readonly (number | undefined)[];
  readonly numbered: readonly (boolean | undefined)[];
}

function dimensionsFor(material: MaterialName, count: number): Dimensions {
  const orientations: AssemblySpec['orientation'][] = ['vertical'];
  if (count >= 2 && count <= 3) orientations.push('horizontal');
  if (count >= 2 && count <= 6) orientations.push('grid');

  return {
    orientations,
    columns: [2, 3].filter((value) => value <= count && count % value === 0),
    numbered: material === 'sequence' ? [undefined, true] : [undefined],
  };
}

function connectionsFor(orientation: AssemblySpec['orientation']): readonly AssemblySpec['connection'][] {
  switch (orientation) {
    case 'horizontal':
      return HORIZONTAL_CONNECTIONS;
    case 'grid':
      return GRID_CONNECTIONS;
    case 'vertical':
      return VERTICAL_CONNECTIONS;
  }
}

function distributionsFor(
  orientation: AssemblySpec['orientation'],
): readonly AssemblySpec['distribution'][] {
  return orientation === 'grid' ? GRID_DISTRIBUTIONS : DISTRIBUTIONS;
}

/**
 * Every record the compiler accepts for this material and this content, one per
 * visual key. Deterministic order: the series rule owns the shuffle.
 */
export function legalAssemblies(
  material: MaterialName,
  slots: MaterialSlots,
): AssemblySpec[] {
  const count = slots.items.length;
  const seen = new Set<string>();
  const result: AssemblySpec[] = [];
  const dimensions = dimensionsFor(material, count);

  for (const orientation of dimensions.orientations) {
    for (const connection of connectionsFor(orientation)) {
      for (const distribution of distributionsFor(orientation)) {
        for (const columns of orientation === 'grid' ? dimensions.columns.filter((value) => value !== undefined) : [undefined]) {
          for (const defaultForm of DEFAULT_UNIT_FORMS) {
            for (const focalForm of FOCAL_UNIT_FORMS) {
              for (let index = 0; index < count; index += 1) {
                for (const numbered of dimensions.numbered) {
                  const candidate: AssemblySpec = {
                    material,
                    orientation,
                    connection,
                    distribution,
                    ...(columns === undefined ? {} : { columns }),
                    defaultForm,
                    focal: { index, form: focalForm },
                    ...(numbered === true ? { numbered: true } : {}),
                  };
                  if (planAssembly(candidate, slots).issues.length > 0) continue;

                  const key = visualKey(candidate);
                  if (seen.has(key)) continue;
                  seen.add(key);
                  result.push(candidate);
                }
              }
            }
          }
        }
      }
    }
  }

  // A material whose reading is ordered cannot leave the vertical axis; the
  // compiler already rejects it, this keeps the pool honest if that changes.
  return result.filter((spec) => MATERIALS[material].reading === 'equal' || spec.orientation === 'vertical');
}
