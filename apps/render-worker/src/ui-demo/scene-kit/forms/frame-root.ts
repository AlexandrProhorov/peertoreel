import { row, stack } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';

/**
 * The invisible parent of a frame.
 *
 * All blocks of a frame are children of one root that owns the space: it keeps
 * them in a single column and decides whether the leftover is taken by the
 * focus (`fill`) or stays around an anchored object (`object`). Blocks never
 * position themselves outside this parent.
 */

export const FRAME_ROLES = ['focus', 'support', 'anchor'] as const;
export type FrameRole = (typeof FRAME_ROLES)[number];

export const FRAME_SPACES = ['fill', 'object'] as const;
export type FrameSpace = (typeof FRAME_SPACES)[number];

export interface FrameChild {
  readonly node: TreeNode;
  readonly role: FrameRole;
}

export interface FrameRootSpec {
  readonly space: FrameSpace;
  /** 1–3 children; exactly one focus. */
  readonly children: readonly FrameChild[];
  readonly padding?: number;
  readonly gap?: number;
}

export interface FrameRootIssue {
  readonly code: 'capacity' | 'role' | 'missing';
  readonly message: string;
}

export function frameRootIssues(spec: FrameRootSpec): FrameRootIssue[] {
  const issues: FrameRootIssue[] = [];
  const focus = spec.children.filter((child) => child.role === 'focus');
  const anchors = spec.children.filter((child) => child.role === 'anchor');

  if (spec.children.length < 1 || spec.children.length > 3) {
    issues.push({
      code: 'capacity',
      message: `a frame root holds 1–3 children, got ${String(spec.children.length)}`,
    });
  }

  if (focus.length !== 1) {
    issues.push({
      code: 'role',
      message: `a frame root needs exactly one focus, got ${String(focus.length)}`,
    });
  }

  if (spec.space === 'object') {
    if (anchors.length === 0) {
      issues.push({
        code: 'missing',
        message: 'an object frame needs a sibling anchor (title or caption)',
      });
    }
    if (spec.children.some((child) => child.role === 'support')) {
      issues.push({
        code: 'role',
        message: 'an object frame has no support children; use an anchor or the focus',
      });
    }
  }

  return issues;
}

export class FrameRootError extends Error {
  readonly issues: readonly FrameRootIssue[];

  constructor(issues: readonly FrameRootIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'FrameRootError';
    this.issues = issues;
  }
}

export interface BuiltFrameRoot {
  readonly tree: TreeNode;
  readonly space: FrameSpace;
}

export function composeFrameRoot(spec: FrameRootSpec): BuiltFrameRoot {
  const issues = frameRootIssues(spec);
  if (issues.length > 0) throw new FrameRootError(issues);

  const padding = spec.padding ?? 24;
  const gap = spec.gap ?? 16;

  if (spec.space === 'object') {
    // One centred column: all children share its width, the leftover is the declared air.
    const group = stack(
      spec.children.map((child) => child.node),
      { width: 'fill', maxWidth: 75, gap, align: 'stretch' },
    );

    return {
      tree: row([group], { grow: 1, padding, justify: 'center', align: 'center' }),
      space: 'object',
    };
  }

  const children: TreeNode[] = [];
  for (let index = 0; index < spec.children.length; index += 1) {
    const child = spec.children[index];
    if (child === undefined) continue;

    if (child.role !== 'focus') {
      children.push(child.node);
      continue;
    }

    // The focus owns the leftover height; captions that follow it stay in its band.
    const trailing: TreeNode[] = [];
    while (spec.children[index + 1]?.role === 'anchor') {
      const next = spec.children[index + 1];
      if (next === undefined) break;
      trailing.push(next.node);
      index += 1;
    }

    children.push(
      stack([child.node, ...trailing], {
        grow: 1,
        justify: 'center',
        align: 'stretch',
        ...(trailing.length === 0 ? {} : { gap }),
      }),
    );
  }

  return {
    tree: stack(children, { grow: 1, padding, gap }),
    space: 'fill',
  };
}
