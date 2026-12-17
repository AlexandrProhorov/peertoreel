import { describe, expect, it } from 'vitest';
import { treeSceneSchema } from '../../spec.js';
import { frameIssues } from './frames.js';
import {
  TREE_MAX_DEPTH,
  isLayoutNode,
  isLeafNode,
  resolveIconSize,
  treeIssues,
  treeNodeSchema,
  type TreeNode,
} from './schema.js';

const text = (value = 'Текст'): TreeNode => ({
  type: 'text',
  value,
  token: 'body',
});

const title = (value = 'Чат', align: 'left' | 'center' = 'left'): TreeNode => ({
  type: 'text',
  value,
  token: 'headline',
  align,
  role: 'title',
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

  it('accepts an icon scale step and resolves it to pixels', () => {
    const icon = { type: 'icon', emoji: '??', size: 'xlarge' } as TreeNode;

    expect(treeNodeSchema.safeParse(icon).success).toBe(true);
    expect(resolveIconSize('compact')).toBe(26);
    expect(resolveIconSize('xlarge')).toBe(69);
    expect(resolveIconSize(40)).toBe(43);
    expect(treeNodeSchema.safeParse({ type: 'icon', name: 'owl', size: 'xl' }).success).toBe(false);
  });

  it('rejects an unknown icon scale step', () => {
    const icon = { type: 'icon', emoji: '??', size: 'xxl' } as unknown as TreeNode;

    expect(treeNodeSchema.safeParse(icon).success).toBe(false);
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

describe('node responsibilities', () => {
  it('classifies layout nodes and element nodes apart', () => {
    for (const node of [
      { type: 'stack' as const, children: [text()] },
      { type: 'row' as const, children: [text()] },
      { type: 'grid' as const, children: [text()] },
      { type: 'overlay' as const, children: [text()] },
    ]) {
      expect(isLayoutNode(node)).toBe(true);
    }

    for (const node of [
      { type: 'card' as const, children: [text()] },
      text(),
      { type: 'badge' as const, value: '−40 %' },
      { type: 'icon' as const, name: 'owl' as const, size: 32 },
      { type: 'line' as const },
    ]) {
      expect(isLayoutNode(node)).toBe(false);
    }
  });

  it('treats a card as a container but not as a layout node', () => {
    expect(isLeafNode({ type: 'card', children: [text()] })).toBe(false);
    expect(isLeafNode({ type: 'badge', value: '−40 %' })).toBe(true);
  });

  it('accepts a card with an inner row layout', () => {
    const node = {
      type: 'card',
      layout: 'row',
      gap: 8,
      children: [
        { type: 'icon', name: 'owl', size: 32 },
        text(),
      ],
    };

    expect(treeNodeSchema.safeParse(node).success).toBe(true);
  });

  it('accepts a grid as a layout node and rejects an impossible column count', () => {
    const grid = { type: 'grid', columns: 2, gap: 16, children: [text(), text()] };

    expect(treeNodeSchema.safeParse(grid).success).toBe(true);
    expect(treeNodeSchema.safeParse({ ...grid, columns: 0 }).success).toBe(false);
    expect(treeNodeSchema.safeParse({ ...grid, columns: 5 }).success).toBe(false);
  });

  it('rejects the old pill name now that the alias is gone', () => {
    expect(treeNodeSchema.safeParse({ type: 'pill', value: '−40 %', tone: 'surface' }).success).toBe(
      false,
    );
  });

  it('rejects a badge without copy', () => {
    expect(treeNodeSchema.safeParse({ type: 'badge', value: '' }).success).toBe(false);
  });

  it('accepts a vertical line and rejects an unknown axis', () => {
    expect(treeNodeSchema.safeParse({ type: 'line', axis: 'y' }).success).toBe(true);
    expect(treeNodeSchema.safeParse({ type: 'line', axis: 'z' }).success).toBe(false);
  });

  it('accepts a trade-off plot and rejects an invalid point count', () => {
    const plot = {
      type: 'plot' as const,
      x: { label: 'Цена', min: 0, max: 100 },
      y: { label: 'Функции', min: 0, max: 100 },
      points: [
        { id: 'a', label: 'A', x: 10, y: 90 },
        { id: 'b', label: 'B', x: 90, y: 10 },
      ],
      quadrants: { x: 0.5, y: 0.5 },
    };

    expect(treeNodeSchema.safeParse(plot).success).toBe(true);
    expect(treeNodeSchema.safeParse({ ...plot, points: [plot.points[0]] }).success).toBe(false);
    expect(treeNodeSchema.safeParse({ ...plot, quadrants: { x: 1.5, y: 0.5 } }).success).toBe(false);
  });

  it('accepts a bar within 0..1 and rejects an out-of-range ratio', () => {
    expect(treeNodeSchema.safeParse({ type: 'bar', ratio: 0.5 }).success).toBe(true);
    expect(treeNodeSchema.safeParse({ type: 'bar', ratio: 1.5 }).success).toBe(false);
    expect(treeNodeSchema.safeParse({ type: 'bar', ratio: 0.5, referenceRatio: 2 }).success).toBe(
      false,
    );
  });

  it('accepts an emphasis marker on either card edge', () => {
    expect(treeNodeSchema.safeParse({ type: 'card', marker: 'start', children: [text()] }).success).toBe(
      true,
    );
    expect(treeNodeSchema.safeParse({ type: 'card', marker: 'middle', children: [text()] }).success).toBe(
      false,
    );
  });
});

const bubble = (side: 'start' | 'end', order: number): TreeNode => ({
  type: 'row',
  justify: side === 'end' ? 'end' : 'start',
  children: [
    {
      type: 'card',
      width: 'fit',
      maxWidth: 75,
      role: 'bubble',
      side,
      order,
      children: [text('Сообщение')],
    },
  ],
});

const chatTree = (): TreeNode => ({
  type: 'stack',
  children: [title(), bubble('end', 0), bubble('start', 1)],
});

describe('frame contracts', () => {
  it('accepts a chat with a title and two sides', () => {
    expect(frameIssues(chatTree(), 'chat')).toEqual([]);
  });

  it('requires a chat title outside the bubbles', () => {
    const tree: TreeNode = { type: 'stack', children: [bubble('end', 0), bubble('start', 1)] };
    expect(frameIssues(tree, 'chat')).toContain('chat needs a title outside the bubbles');
  });

  it('does not require a width cap: width belongs to the preset and fit', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        title(),
        {
          type: 'row',
          justify: 'end',
          children: [
            {
              type: 'card',
              role: 'bubble',
              side: 'end',
              order: 0,
              children: [text('Сообщение')],
            },
          ],
        },
        bubble('start', 1),
      ],
    };

    expect(frameIssues(tree, 'chat')).toEqual([]);
  });

  it('requires the bubble side to be declared', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        title(),
        {
          type: 'stack',
          children: [
            {
              type: 'card',
              width: 'fit',
              maxWidth: 75,
              role: 'bubble',
              order: 0,
              children: [text('Сообщение')],
            },
          ],
        },
        bubble('end', 1),
      ],
    };

    expect(frameIssues(tree, 'chat')).toContain('a chat bubble must declare its side');
  });

  it('reads the declared side and emphasis, not the row alignment', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        title(),
        {
          type: 'row',
          justify: 'start',
          children: [
            {
              type: 'card',
              width: 'fit',
              maxWidth: 75,
              emphasis: true,
              role: 'bubble',
              side: 'end',
              order: 0,
              children: [text('Справа')],
            },
          ],
        },
        bubble('start', 1),
      ],
    };

    expect(frameIssues(tree, 'chat', { accentSide: 'right' })).toEqual([]);
    expect(frameIssues(tree, 'chat', { accentSide: 'left' })).toContain(
      'the emphasised reply must be on the left',
    );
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
        title(),
        {
          type: 'row',
          justify: side === 'right' ? 'end' : 'start',
          children: [
            {
              type: 'card',
              width: 'fit',
              maxWidth: 75,
              emphasis: true,
              role: 'bubble',
              side: side === 'right' ? 'end' : 'start',
              order: 0,
              children: [text('Да')],
            },
          ],
        },
        {
          type: 'row',
          justify: side === 'right' ? 'start' : 'end',
          children: [
            {
              type: 'card',
              width: 'fit',
              maxWidth: 75,
              role: 'bubble',
              side: side === 'right' ? 'start' : 'end',
              order: 1,
              children: [text('Ок')],
            },
          ],
        },
      ],
    });

    expect(frameIssues(withAccent('right'), 'chat', { accentSide: 'right' })).toEqual([]);
    expect(frameIssues(withAccent('right'), 'chat', { accentSide: 'left' })).toContain(
      'the emphasised reply must be on the left',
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
      children: [title('Чат', 'center'), bubble('end', 0), bubble('start', 1)],
    };

    expect(frameIssues(tree, 'chat', { titleAlign: 'center' })).toEqual([]);
    expect(frameIssues(tree, 'chat', { titleAlign: 'left' })).toContain(
      'title must be aligned left',
    );
  });

  it('no longer reads a tree without declared semantics', () => {
    const legacy: TreeNode = {
      type: 'stack',
      children: [
        { type: 'text', value: 'Чат', token: 'headline' },
        {
          type: 'row',
          justify: 'end',
          children: [{ type: 'card', width: 'fit', maxWidth: 75, children: [text('Да')] }],
        },
        {
          type: 'row',
          justify: 'start',
          children: [{ type: 'card', width: 'fit', maxWidth: 75, children: [text('Ок')] }],
        },
      ],
    };

    const issues = frameIssues(legacy, 'chat');

    expect(issues).toContain('chat needs a title outside the bubbles');
    expect(issues).toContain('chat needs 2–8 bubbles, got 0');
  });
});
