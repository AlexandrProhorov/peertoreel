import { describe, expect, it } from 'vitest';
import { frameTitle } from '../frames/blocks.js';
import { TYPE_SCALE } from '../typography.js';
import { treeNodeSchema } from './schema.js';

describe('type hierarchy', () => {
  it('orders roles from poster down to caption', () => {
    const order = ['poster', 'display', 'headline', 'card', 'body', 'caption'] as const;
    const sizes = order.map((token) => TYPE_SCALE[token].fontSize);

    expect(sizes).toEqual([...sizes].sort((left, right) => right - left));
    expect(new Set(sizes).size).toBe(sizes.length);
  });

  it('gives a frame title the poster token and the title role', () => {
    const node = frameTitle('Следи за финансами', 'left');

    expect(node.token).toBe('poster');
    expect(node.role).toBe('title');
    expect(treeNodeSchema.safeParse(node).success).toBe(true);
  });
});
