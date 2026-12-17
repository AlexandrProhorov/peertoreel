import { card, row, stack, text, title } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import { TREE_PRESETS, type TreePreset } from '../tree/style.js';
import { composeFlow, type CompositionUnit } from './composition.js';
import {
  formSpecSchema,
  formKey,
  type FormComposition,
  type FormItem,
  type FormSpec,
} from './spec.js';
import { formIssues, type FormSpecIssue } from './validate.js';
import { FORM_STYLE } from './style.js';

/**
 * The single form compiler.
 *
 * It turns a spec into a tree: an entry renderer (card/row), the composition
 * core, and a frame with an optional title and footer. A new form is a new spec
 * here, not a new module.
 */

export class FormSpecError extends Error {
  readonly issues: readonly FormSpecIssue[];

  constructor(issues: readonly FormSpecIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'FormSpecError';
    this.issues = issues;
  }
}

export interface BuiltForm {
  readonly tree: TreeNode;
  readonly composition: FormComposition;
  readonly key: string;
}

export interface FormPlan {
  readonly spec: FormSpec | null;
  readonly issues: string[];
}

/** The model boundary: parse, then check the combination. Never throws. */
export function planForm(input: unknown): FormPlan {
  const parsed = formSpecSchema.safeParse(input);
  if (!parsed.success) {
    return {
      spec: null,
      issues: parsed.error.issues
        .slice(0, 8)
        .map((issue) => `${issue.path.map(String).join('.') || '$'}: ${issue.message}`),
    };
  }

  return {
    spec: parsed.data,
    issues: formIssues(parsed.data).map((issue) => `${issue.code}: ${issue.message}`),
  };
}

function entryCard(item: FormItem, preset: TreePreset): TreeNode {
  const children: TreeNode[] = [text(item.label, 'body', { maxLines: 2 })];
  if (item.body !== undefined) {
    children.push(text(item.body, 'caption', { color: 'muted', maxLines: 2 }));
  }
  if (item.meta !== undefined) {
    children.push(text(item.meta, 'caption', { color: 'muted', maxLines: 1 }));
  }

  return card(children, {
    width: 'fill',
    fill: preset.plate ? 'surface' : 'none',
    radius: preset.radius,
    padding: preset.padding,
    gap: FORM_STYLE.entryGap,
  });
}

function entryRow(item: FormItem): TreeNode {
  const children: TreeNode[] = [text(item.label, 'body', { maxLines: 2 })];
  if (item.value !== undefined) {
    children.push(text(item.value, 'card', { maxLines: 1 }));
  }

  return row(children, {
    width: 'fill',
    justify: 'between',
    align: 'center',
    gap: FORM_STYLE.entryGap,
    padding: FORM_STYLE.rowPadding,
  });
}

function renderEntry(item: FormItem, composition: FormComposition): TreeNode {
  return composition.entry === 'row'
    ? entryRow(item)
    : entryCard(item, TREE_PRESETS.card);
}

function frame(spec: FormSpec, flow: TreeNode): TreeNode {
  const children = [
    ...(spec.slots.title === undefined ? [] : [title(spec.slots.title, 'left')]),
    flow,
    ...(spec.slots.footer === undefined
      ? []
      : [text(spec.slots.footer, 'caption', { color: 'muted', maxLines: 1 })]),
  ];

  return stack(children, {
    grow: 1,
    padding: FORM_STYLE.framePadding,
    gap: FORM_STYLE.frameGap,
  });
}

function buildBody(spec: FormSpec): BuiltForm {
  const units: CompositionUnit[] = spec.slots.items.map((item) => ({
    node: renderEntry(item, spec.composition),
  }));

  const flow = composeFlow(units, {
    orientation: spec.composition.orientation,
    distribution: spec.composition.distribution,
    connection: spec.composition.connection,
    gap: spec.composition.orientation === 'horizontal' ? FORM_STYLE.splitGap : FORM_STYLE.flowGap,
    ...(spec.composition.columns === undefined ? {} : { columns: spec.composition.columns }),
  });

  return {
    tree: flow,
    composition: spec.composition,
    key: formKey(spec.composition),
  };
}

/** The form without its frame: what a portal hosts as an object. */
export function compileFormBody(spec: FormSpec): BuiltForm {
  const issues = formIssues(spec);
  if (issues.length > 0) throw new FormSpecError(issues);

  return buildBody(spec);
}

export function compileForm(spec: FormSpec): BuiltForm {
  const issues = formIssues(spec);
  if (issues.length > 0) throw new FormSpecError(issues);

  const body = buildBody(spec);

  return {
    tree: frame(spec, body.tree),
    composition: body.composition,
    key: body.key,
  };
}
