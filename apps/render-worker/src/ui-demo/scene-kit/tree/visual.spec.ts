import { describe, expect, it } from 'vitest';
import { emojiIcon } from '../frames/blocks.js';
import { treeIssues, treeNodeSchema } from './schema.js';

describe('visual language primitives', () => {
  it('allows a large emoji subject', () => {
    const icon = emojiIcon('🚀', 320);

    expect(treeNodeSchema.safeParse(icon).success).toBe(true);
    expect(treeIssues(icon)).toEqual([]);
  });

  it('still caps an emoji subject at 480', () => {
    expect(treeNodeSchema.safeParse(emojiIcon('🚀', 480)).success).toBe(true);
    expect(treeNodeSchema.safeParse(emojiIcon('🚀', 520)).success).toBe(false);
  });
});
