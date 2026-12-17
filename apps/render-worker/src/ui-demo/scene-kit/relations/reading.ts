import { isLeafNode, type TreeNode } from '../tree/schema.js';

/**
 * Reading-order check shared by every ordered relation.
 *
 * The invariant is semantic and layout-agnostic: units declare their position
 * in the sequence, and the tree must present them in that same order. The
 * container type no longer matters — a stack, a row, a grid or a group card are
 * only ways to place the same sequence. A composition that reorders the units
 * (for example, groups all replies of one speaker side by side) is rejected.
 */

interface OrderedUnit {
  readonly role: 'bubble' | 'step';
  readonly order: number | undefined;
}

function collectUnits(node: TreeNode, units: OrderedUnit[]): void {
  if (isLeafNode(node)) return;

  if (node.type === 'card' && (node.role === 'bubble' || node.role === 'step')) {
    units.push({ role: node.role, order: node.order });
  }

  // A unit may sit inside a group card; keep walking instead of stopping at it.
  for (const child of node.children) collectUnits(child, units);
}

/** Units are ordered 0..n-1 in the order a viewer walks the tree. */
export function readingIssues(node: TreeNode, label: string): string[] {
  const units: OrderedUnit[] = [];
  collectUnits(node, units);

  if (units.length === 0) return [];

  const orders = units.map((unit) => unit.order);
  if (orders.some((order) => order === undefined)) {
    return [`${label} units must declare their order`];
  }

  const positions = orders.map((order) => order ?? -1);
  if (positions.some((order, index) => order !== index)) {
    return [
      `${label} must read in the declared order 0..n-1, got ${positions.map(String).join(', ')}`,
    ];
  }

  return [];
}
