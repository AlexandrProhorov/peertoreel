import { isLeafNode, type TreeNode } from '../tree/schema.js';

/**
 * Reading-order checks shared by every ordered relation.
 *
 * The tree has no ordered-list node yet, so the contract verifies the property
 * that matters: units marked as bubbles/steps must not be split across parallel
 * containers. A split asks the viewer to read groups side by side, and the
 * sequence is lost.
 */

export function containsSequenced(node: TreeNode): boolean {
  if (node.type === 'card' && (node.role === 'bubble' || node.role === 'step')) return true;
  if (isLeafNode(node)) return false;
  return node.children.some(containsSequenced);
}

export function sequenceIssues(node: TreeNode, label: string): string[] {
  if (isLeafNode(node)) return [];

  const issues: string[] = [];
  if (node.type !== 'stack' && node.children.filter(containsSequenced).length > 1) {
    issues.push(
      `${label} must read as one sequence: units are split across parallel groups (${node.type})`,
    );
  }
  for (const child of node.children) {
    issues.push(...sequenceIssues(child, label));
  }
  return issues;
}
