import { describe, expect, it } from 'vitest';
import { treeSceneSchema } from '../../spec.js';
import { frameIssues } from './frames.js';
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
      `tree depth ${String(TREE_MAX_DEPTH + 1)} exceeds ${String(TREE_MAX_DEPTH)} at "text"`,
    );
  });

  it('limits copy by token', () => {
    const long = text('а'.repeat(181));
    expect(treeNodeSchema.safeParse(long).success).toBe(false);
  });

  it('accepts a long headline only up to its own limit', () => {
    const headline: TreeNode = { type: 'text', value: 'а'.repeat(41), token: 'headline' };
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

const bubble = (side: 'start' | 'end'): TreeNode => ({
  type: 'row',
  justify: side,
  children: [
    {
      type: 'card',
      width: 'fit',
      maxWidth: 75,
      children: [text('Сообщение')],
    },
  ],
});

const chatTree = (): TreeNode => ({
  type: 'stack',
  children: [
    { type: 'text', value: 'Поддержка', token: 'headline' },
    bubble('end'),
    bubble('start'),
  ],
});

describe('frame contracts', () => {
  it('accepts a chat with a title and two sides', () => {
    expect(frameIssues(chatTree(), 'chat')).toEqual([]);
  });

  it('requires a chat title outside the bubbles', () => {
    const tree: TreeNode = { type: 'stack', children: [bubble('end'), bubble('start')] };
    expect(frameIssues(tree, 'chat')).toContain('chat needs a title outside the bubbles');
  });

  it('requires a chat bubble width cap', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        { type: 'text', value: 'Чат', token: 'headline' },
        {
          type: 'row',
          justify: 'end',
          children: [{ type: 'card', children: [text('Сообщение')] }],
        },
      ],
    };

    expect(frameIssues(tree, 'chat')).toContain('a chat bubble must declare maxWidth ≤ 75');
  });

  it('accepts a push list of two full-width cards', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        { type: 'card', width: 'fill', children: [text('Покупка')] },
        { type: 'card', width: 'fill', children: [text('Подписка')] },
      ],
    };

    expect(frameIssues(tree, 'push-list')).toEqual([]);
  });

  it('requires one accented pair for comparison', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        {
          type: 'row',
          children: [
            { type: 'card', width: 'fill', children: [text('Было')] },
            { type: 'card', width: 'fill', fill: 'accent', children: [text('Стало')] },
          ],
        },
      ],
    };

    expect(frameIssues(tree, 'comparison')).toEqual([]);
  });

  it('enforces the chosen accent side', () => {
    const withAccent = (side: 'left' | 'right'): TreeNode => ({
      type: 'stack',
      children: [
        { type: 'text', value: 'Чат', token: 'headline' },
        {
          type: 'row',
          justify: side === 'right' ? 'end' : 'start',
          children: [
            { type: 'card', width: 'fit', maxWidth: 75, fill: 'accent', children: [text('Да')] },
          ],
        },
        {
          type: 'row',
          justify: side === 'right' ? 'start' : 'end',
          children: [{ type: 'card', width: 'fit', maxWidth: 75, children: [text('Ок')] }],
        },
      ],
    });

    expect(frameIssues(withAccent('right'), 'chat', { accentSide: 'right' })).toEqual([]);
    expect(frameIssues(withAccent('right'), 'chat', { accentSide: 'left' })).toContain(
      'accent bubbles must be on the left',
    );
  });

  it('requires an icon when avatar is on', () => {
    expect(frameIssues(chatTree(), 'chat', { avatar: true })).toContain(
      'avatar=true needs an icon inside a bubble',
    );
  });

  it('enforces the chosen title alignment', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        { type: 'text', value: 'Чат', token: 'headline', align: 'center' },
        bubble('end'),
        bubble('start'),
      ],
    };

    expect(frameIssues(tree, 'chat', { titleAlign: 'center' })).toEqual([]);
    expect(frameIssues(tree, 'chat', { titleAlign: 'left' })).toContain(
      'title must be aligned left',
    );
  });
});
