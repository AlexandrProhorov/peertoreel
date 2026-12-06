import { z } from 'zod';
import { portal, stack, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import { FRAME_ZONES, zoneGrid, type FrameZone } from '../tree/zones.js';
import { compileForm, compileFormBody } from './compile.js';
import { formCompositionSchema, formKey, type FormSlots } from './spec.js';
import { formIssues } from './validate.js';

/**
 * A frame spec: a form plus where it lives.
 *
 * `full` puts the form on the whole canvas. `portal` turns it into an object in
 * one of nine cells, optionally with a caption in another cell. The model writes
 * this spec; the compiler checks the combination.
 */

export const framePlacementSchema = z.object({
  form: z.object({
    mode: z.enum(['full', 'portal']).default('full'),
    zone: z.enum(FRAME_ZONES).optional(),
  }),
  caption: z
    .object({
      zone: z.enum(FRAME_ZONES),
    })
    .optional(),
});

export type FramePlacement = z.infer<typeof framePlacementSchema>;

export const frameSpecSchema = z.object({
  composition: formCompositionSchema,
  placement: framePlacementSchema,
});

export type FrameSpec = z.infer<typeof frameSpecSchema>;

export interface FrameIssue {
  readonly code: 'missing' | 'incompatible';
  readonly message: string;
}

export function frameIssues(spec: FrameSpec, slots?: FormSlots): FrameIssue[] {
  const issues: FrameIssue[] = [];
  const { form, caption } = spec.placement;

  if (form.mode === 'portal') {
    if (form.zone === undefined) {
      issues.push({ code: 'missing', message: 'a portal form needs a zone' });
    }
    if (spec.composition.orientation === 'grid') {
      issues.push({ code: 'incompatible', message: 'a portal cannot show a grid' });
    }
    if (slots !== undefined && slots.items.length > 3) {
      issues.push({
        code: 'missing',
        message: `a portal holds 2–3 entries, got ${String(slots.items.length)}`,
      });
    }
    if (caption !== undefined && caption.zone === form.zone) {
      issues.push({ code: 'incompatible', message: 'the caption needs another zone' });
    }
  } else {
    if (form.zone !== undefined) {
      issues.push({ code: 'incompatible', message: 'a full-frame form has no zone' });
    }
    if (caption !== undefined) {
      issues.push({
        code: 'incompatible',
        message: 'a full-frame form cannot share the frame with a caption',
      });
    }
  }

  return issues;
}

/** Stable label of the form plus its placement. */
export function frameKey(spec: FrameSpec): string {
  const { form, caption } = spec.placement;
  return [
    formKey(spec.composition),
    form.mode,
    form.zone ?? '',
    caption?.zone ?? '',
  ].join('|');
}

export interface BuiltFrame {
  readonly tree: TreeNode;
  readonly key: string;
}

function placementCells(
  tree: TreeNode,
  placement: FramePlacement,
  captionText: string | undefined,
): Partial<Record<FrameZone, TreeNode>> {
  const cells: Partial<Record<FrameZone, TreeNode>> = {};
  const zone = placement.form.zone;

  if (zone !== undefined) {
    cells[zone] = stack([portal([tree], { label: 'portal' })], { justify: 'center' });
  }
  if (placement.caption !== undefined && captionText !== undefined) {
    cells[placement.caption.zone] = stack(
      [text(captionText, 'caption', { color: 'muted', align: 'end' })],
      { justify: 'end' },
    );
  }

  return cells;
}

export function compileFrame(
  spec: FrameSpec,
  slots: FormSlots,
  captionText?: string,
): BuiltFrame {
  const problems = formIssues({ composition: spec.composition, slots }).map(
    (issue) => `${issue.code}: ${issue.message}`,
  );
  if (problems.length > 0) {
    throw new Error(problems.join('; '));
  }

  const form = { composition: spec.composition, slots };
  const issues = frameIssues(spec, slots);
  if (issues.length > 0) {
    throw new Error(issues.map((issue) => issue.message).join('; '));
  }

  if (spec.placement.form.mode === 'full') {
    return { tree: compileForm(form).tree, key: frameKey(spec) };
  }

  const body = compileFormBody(form);
  const tree = zoneGrid(placementCells(body.tree, spec.placement, captionText), { padding: 24 });

  return { tree, key: frameKey(spec) };
}
