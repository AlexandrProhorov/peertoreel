import { describe, expect, it } from 'vitest';
import { portal } from '../frames/blocks.js';
import { factsOf } from './facts.js';
import { treeIssues, treeNodeSchema } from './schema.js';

describe('portal element', () => {
  it('hosts a content block', () => {
    const node = portal([{ type: 'text', value: 'Содержимое', token: 'body' }], {
      label: 'portal',
    });

    expect(node.type).toBe('portal');
    expect(treeNodeSchema.safeParse(node).success).toBe(true);
    expect(treeIssues(node)).toEqual([]);
  });

  it('needs at least one content block', () => {
    const parsed = treeNodeSchema.safeParse({
      type: 'portal',
      label: 'portal',
      children: [],
    });

    expect(parsed.success).toBe(false);
  });

  it('keeps shrink between half and one', () => {
    const base = {
      type: 'portal' as const,
      children: [{ type: 'text' as const, value: 'Текст', token: 'body' as const }],
    };

    expect(treeNodeSchema.safeParse({ ...base, shrink: 0.5 }).success).toBe(true);
    expect(treeNodeSchema.safeParse({ ...base, shrink: 0.4 }).success).toBe(false);
    expect(treeNodeSchema.safeParse({ ...base, shrink: 1 }).success).toBe(true);
  });

  it('keeps its content readable by frame contracts', () => {
    const tree = portal([
      {
        type: 'stack',
        children: [{ type: 'text', value: 'Внутри', token: 'body' }],
      },
    ]);

    expect(factsOf(tree).plainTexts.map((entry) => entry.value)).toEqual(['Внутри']);
  });
});
