import { describe, expect, it } from 'vitest';
import { treeSceneSchema } from '../../spec.js';
import { TREE_MAX_DEPTH, treeIssues, treeNodeSchema, type TreeNode } from './schema.js';

const text = (value = 'Текст'): TreeNode => ({
  type: 'text',
  value,
  token: 'body',
});

function nested(depth: number): TreeNode {
  let node: TreeNode = text();
  for (let level = 2; level <= depth; level += 1) {
    node = { type: 'stack', children: [node] };
  }
  return node;
}

describe('tree schema', () => {
  it('accepts a tree up to the declared depth', () => {
    expect(treeIssues(nested(TREE_MAX_DEPTH))).toEqual([]);
  });

  it('rejects a tree deeper than the limit', () => {
    expect(treeIssues(nested(TREE_MAX_DEPTH + 1))).toContain(
      `tree depth 5 exceeds 4 at "text"`,
    );
  });

  it('limits copy by token', () => {
    const long = text('а'.repeat(121));
    expect(treeNodeSchema.safeParse(long).success).toBe(false);
  });

  it('accepts a long headline only up to its own limit', () => {
    const headline: TreeNode = { type: 'text', value: 'а'.repeat(33), token: 'headline' };
    expect(treeNodeSchema.safeParse(headline).success).toBe(false);
  });

  it('drops coordinates instead of rendering them', () => {
    const parsed = treeNodeSchema.parse({
      ...text(),
      x: 10,
      y: 20,
      height: 400,
    }) as unknown as Record<string, unknown>;
    expect('x' in parsed).toBe(false);
    expect('y' in parsed).toBe(false);
    expect('height' in parsed).toBe(false);
  });

  it('rejects a scene whose tree is too deep', () => {
    const scene = {
      id: 'deep',
      device: 'tree',
      durationSec: 4,
      themeId: 'studio-dark',
      tree: nested(TREE_MAX_DEPTH + 1),
    };

    expect(treeSceneSchema.safeParse(scene).success).toBe(false);
  });
});
