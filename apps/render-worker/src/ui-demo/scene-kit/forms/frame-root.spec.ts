import { describe, expect, it } from 'vitest';
import { stack, text } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  FrameRootError,
  composeFrameRoot,
  frameRootIssues,
  type FrameRootSpec,
} from './frame-root.js';

const focus = { node: text('Объект', 'card'), role: 'focus' as const };
const anchor = { node: text('Подпись', 'caption'), role: 'anchor' as const };
const support = { node: text('Подзаголовок', 'caption'), role: 'support' as const };

describe('frame root', () => {
  it('fills with one focus and content-sized supports', () => {
    const spec: FrameRootSpec = { space: 'fill', children: [support, focus] };
    const built = composeFrameRoot(spec);

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.tree.type).toBe('stack');
    if (built.tree.type !== 'stack') return;
    expect(built.tree.children[0]?.type).toBe('text');
    expect(built.tree.children[1]?.type).toBe('stack');
    if (built.tree.children[1]?.type === 'stack') {
      expect(built.tree.children[1].grow).toBe(1);
    }
  });

  it('centres an anchored object column and its sibling caption', () => {
    const spec: FrameRootSpec = { space: 'object', children: [focus, anchor] };
    const built = composeFrameRoot(spec);

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.tree.type).toBe('row');
    if (built.tree.type !== 'row') return;
    expect(built.tree.justify).toBe('center');
    const group = built.tree.children[0];
    expect(group?.type).toBe('stack');
    if (group?.type === 'stack') expect(group.children).toHaveLength(2);
  });

  it('rejects an object without an anchor', () => {
    expect(frameRootIssues({ space: 'object', children: [focus] })).toContainEqual({
      code: 'missing',
      message: 'an object frame needs a sibling anchor (title or caption)',
    });
  });

  it('rejects support children in an object frame', () => {
    expect(
      frameRootIssues({ space: 'object', children: [focus, support, anchor] }),
    ).toContainEqual({
      code: 'role',
      message: 'an object frame has no support children; use an anchor or the focus',
    });
  });

  it('keeps captions that follow the focus in its band', () => {
    const spec: FrameRootSpec = { space: 'fill', children: [support, focus, anchor] };
    const built = composeFrameRoot(spec);

    expect(built.tree.type).toBe('stack');
    if (built.tree.type !== 'stack') return;
    expect(built.tree.children).toHaveLength(2);
    const cluster = built.tree.children[1];
    expect(cluster?.type).toBe('stack');
    if (cluster?.type === 'stack') expect(cluster.children).toHaveLength(2);
  });

  it('requires exactly one focus', () => {
    expect(
      frameRootIssues({ space: 'fill', children: [focus, focus] }),
    ).toContainEqual({ code: 'role', message: 'a frame root needs exactly one focus, got 2' });
  });

  it('caps the root at three children', () => {
    expect(
      frameRootIssues({
        space: 'fill',
        children: [focus, support, support, support],
      }),
    ).toContainEqual({ code: 'capacity', message: 'a frame root holds 1–3 children, got 4' });
  });

  it('refuses an impossible root with a typed error', () => {
    expect(() => composeFrameRoot({ space: 'object', children: [focus] })).toThrow(
      FrameRootError,
    );
    expect(() =>
      composeFrameRoot({ space: 'fill', children: [{ node: stack([text('x', 'body')]), role: 'focus' }] }),
    ).not.toThrow();
  });
});
