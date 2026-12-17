import { grid, line, row, stack } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';

/**
 * The composition core: independent operations over a sequence of units.
 *
 * Units are any subtrees. The core knows nothing about what they mean; it only
 * orients them, distributes them and connects them. Forms are specs compiled
 * through this core, not separate renderers.
 */

export const COMPOSITION_AXES = {
  orientation: ['vertical', 'horizontal', 'grid'],
  distribution: ['start', 'center', 'end', 'between'],
  connection: ['none', 'divider', 'rail'],
} as const;

export type CompositionOrientation = (typeof COMPOSITION_AXES.orientation)[number];
export type CompositionDistribution = (typeof COMPOSITION_AXES.distribution)[number];
export type CompositionConnection = (typeof COMPOSITION_AXES.connection)[number];

export interface CompositionUnit {
  readonly node: TreeNode;
}

export interface CompositionSpec {
  readonly orientation: CompositionOrientation;
  readonly distribution: CompositionDistribution;
  readonly connection: CompositionConnection;
  readonly gap: number;
  /** Only for `grid`. */
  readonly columns?: number;
}

function justifyFor(
  distribution: CompositionDistribution,
): 'start' | 'center' | 'end' | 'between' | undefined {
  switch (distribution) {
    case 'between':
      return 'between';
    default:
      return distribution;
  }
}

function separator(orientation: CompositionOrientation): TreeNode {
  return orientation === 'horizontal' ? line({ axis: 'y' }) : line();
}

function interleave(
  nodes: readonly TreeNode[],
  orientation: CompositionOrientation,
): TreeNode[] {
  const result: TreeNode[] = [];
  for (const [index, node] of nodes.entries()) {
    if (index > 0) result.push(separator(orientation));
    result.push(node);
  }

  return result;
}

export function composeFlow(units: readonly CompositionUnit[], spec: CompositionSpec): TreeNode {
  if (units.length === 0) throw new Error('a composition needs at least one unit');

  const nodes = units.map((unit) => unit.node);
  const justify = justifyFor(spec.distribution);

  if (spec.orientation === 'grid') {
    return grid(spec.connection === 'divider' ? interleave(nodes, 'grid') : nodes, {
      columns: spec.columns ?? 2,
      gap: spec.gap,
      align: 'stretch',
    });
  }

  const connected = spec.connection === 'divider' ? interleave(nodes, spec.orientation) : nodes;
  const body =
    spec.orientation === 'horizontal'
      ? row(connected, {
          gap: spec.gap,
          align: 'stretch',
          ...(justify === undefined ? {} : { justify }),
        })
      : stack(connected, { gap: spec.gap, ...(justify === undefined ? {} : { justify }) });

  return spec.connection === 'rail'
    ? row([line({ axis: 'y', color: 'muted' }), body], { gap: spec.gap, align: 'stretch' })
    : body;
}
