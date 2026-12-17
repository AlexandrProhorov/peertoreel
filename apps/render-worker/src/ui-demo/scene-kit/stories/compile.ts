import { stack, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';
import { bodyLayoutFor, buildBody, stepDown, stepsFor, type BodyLayout, type FormAxis } from './body.js';
import { capacityFor, layoutKey } from './capacity.js';
import { STORY_DEFINITIONS } from './definitions.js';
import { BLOCKS, withReveal, type BlockDefinition } from './form-blocks.js';
import { buildFrame } from './frame.js';
import {
  STORY_VARIANTS,
  frameRequestSchema,
  storyRequestSchema,
  type BlockFormRequest,
  type FormRequest,
  type FrameRequest,
  type RelationFormRequestSchema,
  type StoryFit,
  type StoryName,
  type StoryPlacement,
  type StoryRequest,
} from './schema.js';
import { RELATIONS, composeRelation } from '../relations/registry.js';
import { RELATION_UNIT, UNIT_STYLES, type UnitScale } from '../tree/units.js';

/**
 * The single form compiler.
 *
 * A form is either a named recipe (`story + variant + slots`) or an author-mode
 * request (`blocks[] + slots`). Both end in one tree per form; the frame —
 * bands, body zones, placement — is assembled by `compileFrame`, never by the
 * model.
 */

export type StoryIssueCode = 'schema' | 'variant' | 'capacity' | 'form' | 'frame' | 'block';

export interface StoryIssue {
  readonly code: StoryIssueCode;
  readonly message: string;
}

export class StorySpecError extends Error {
  readonly issues: readonly StoryIssue[];

  constructor(issues: readonly StoryIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'StorySpecError';
    this.issues = issues;
  }
}

export interface BuiltStory {
  readonly form: TreeNode;
  /** Null for an author-mode block form: it has no story name. */
  readonly story: StoryName | null;
  readonly variant: string;
  readonly key: string;
  readonly placement: StoryPlacement;
  readonly unitScale: UnitScale;
  readonly fit: StoryFit;
  readonly count: number;
}

export interface BuiltFrame {
  readonly tree: TreeNode;
  readonly forms: readonly BuiltStory[];
  readonly layout: BodyLayout;
  readonly placement: StoryPlacement;
  readonly key: string;
  readonly frameTitle: string | undefined;
  readonly footer: string | undefined;
}

export interface StoryPlan {
  readonly request: StoryRequest | null;
  readonly issues: string[];
}

const MULTI_PLACEMENT: StoryPlacement = { width: 'full', anchor: 'auto', align: 'center' };

export function isBlockForm(request: FormRequest): request is BlockFormRequest {
  return 'blocks' in request;
}

export function isRelationForm(request: FormRequest): request is RelationFormRequestSchema {
  return 'relation' in request;
}

function zodIssues(error: {
  readonly issues: ReadonlyArray<{ readonly path: PropertyKey[]; readonly message: string }>;
}): StoryIssue[] {
  return error.issues.slice(0, 8).map((issue) => ({
    code: 'schema',
    message: `${issue.path.map(String).join('.') || '$'}: ${issue.message}`,
  }));
}

function issuesForStory(request: StoryRequest): StoryIssue[] {
  const issues: StoryIssue[] = [];
  const definition = STORY_DEFINITIONS[request.story];

  if (!STORY_VARIANTS[request.story].includes(request.variant)) {
    issues.push({
      code: 'variant',
      message: `${request.story} has no variant "${request.variant}"`,
    });
  }

  const parsed = definition.slots.safeParse(request.slots);
  if (!parsed.success) {
    issues.push(
      ...zodIssues(parsed.error).map((issue) => ({
        ...issue,
        message: `slots.${issue.message}`,
      })),
    );
  }

  return issues;
}

function blockOf(name: string): BlockDefinition | undefined {
  return (BLOCKS as Record<string, BlockDefinition>)[name];
}

function issuesForBlockForm(request: BlockFormRequest): StoryIssue[] {
  const issues: StoryIssue[] = [];

  request.blocks.forEach((spec, index) => {
    const block = blockOf(spec.block);

    if (block === undefined) {
      issues.push({
        code: 'block',
        message: `blocks[${String(index + 1)}]: unknown block "${spec.block}"`,
      });
      return;
    }

    if (block.params !== undefined) {
      const parsed = block.params.safeParse(spec.params ?? {});
      if (!parsed.success) {
        issues.push(
          ...zodIssues(parsed.error).map((issue) => ({
            ...issue,
            message: `blocks[${String(index + 1)}].params.${issue.message}`,
          })),
        );
        return;
      }
    }

    const slots =
      typeof request.slots === 'object' && request.slots !== null
        ? (request.slots as Record<string, unknown>)
        : {};
    const reason = block.capacity?.(slots, spec.params ?? {});

    if (reason !== null && reason !== undefined) {
      issues.push({ code: 'capacity', message: `blocks[${String(index + 1)}]: ${reason}` });
    }
  });

  return issues;
}

function issuesForForm(request: FormRequest): StoryIssue[] {
  if (isBlockForm(request)) return issuesForBlockForm(request);
  if (isRelationForm(request)) return issuesForRelation(request);

  return issuesForStory(request);
}

function issuesForRelation(request: RelationFormRequestSchema): StoryIssue[] {
  const module = RELATIONS[request.relation];
  if (module.variants[request.variant] === undefined) {
    return [
      {
        code: 'variant',
        message: `unknown variant ${request.variant} for ${request.relation}; legal: ${Object.keys(module.variants).join(', ')}`,
      },
    ];
  }

  const parsed = module.slots.safeParse(request.slots);

  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => ({
        code: 'schema' as const,
        message: `${request.relation}/${request.variant}: ${issue.path.join('.')}: ${issue.message}`,
      }));
}

function axisOf(request: FrameRequest): FormAxis {
  return request.forms.some((form) => {
    if (isRelationForm(form)) {
      return RELATIONS[form.relation].variants[form.variant]?.fit.shape === 'dense';
    }

    return !isBlockForm(form) && STORY_DEFINITIONS[form.story].axis === 'horizontal';
  })
    ? 'horizontal'
    : 'vertical';
}

function layoutOf(request: FrameRequest): BodyLayout {
  return bodyLayoutFor(request.forms.length, axisOf(request));
}

function issuesForFrame(request: FrameRequest): StoryIssue[] {
  const issues: StoryIssue[] = [];

  request.forms.forEach((form, index) => {
    for (const issue of issuesForForm(form)) {
      issues.push({ code: issue.code, message: `forms[${String(index + 1)}]: ${issue.message}` });
    }
  });

  if (request.forms.length > 1 && request.forms.some(isBlockForm)) {
    issues.push({
      code: 'capacity',
      message: 'a composed block form takes the whole frame for now',
    });
  }

  if (request.forms.length > 1) {
    const definitions = request.forms
      .filter((form): form is StoryRequest => !isBlockForm(form) && !isRelationForm(form))
      .map((form) => STORY_DEFINITIONS[form.story]);
    const fullBleed = definitions.find((definition) => definition.fullBleed === true);

    if (fullBleed !== undefined) {
      issues.push({
        code: 'capacity',
        message: `${fullBleed.story} owns the whole frame and cannot share the body`,
      });
    }

    const wide = definitions.find((definition) => definition.axis === 'horizontal');
    if (wide !== undefined && request.forms.length > 2) {
      issues.push({
        code: 'capacity',
        message: `${wide.story} is a wide form: at most 2 zones, got ${String(request.forms.length)}`,
      });
    }
  }

  /* Capacity is a zone property: the same form may hold more rows alone than in
     a quarter. The matrix (`ui:lab-mzb-matrix`) calibrates every number. */
  const layout = layoutOf(request);
  request.forms.forEach((form, index) => {
    if (isBlockForm(form) || isRelationForm(form)) return;

    const definition = STORY_DEFINITIONS[form.story];
    const parsed = definition.slots.safeParse(form.slots);
    const max = capacityFor(form.story, layout);

    if (!parsed.success || max === undefined) return;

    const count = definition.count(parsed.data);
    if (count > max) {
      issues.push({
        code: 'capacity',
        message:
          `forms[${String(index + 1)}]: ${form.story} holds at most ${String(max)} ` +
          `${definition.countUnit} in ${layoutKey(layout)}, got ${String(count)}`,
      });
    }
  });

  return issues;
}

/** The model boundary: parse, then check. Never throws. */
export function planStory(input: unknown): StoryPlan {
  const parsed = storyRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      request: null,
      issues: zodIssues(parsed.error).map((issue) => `${issue.code}: ${issue.message}`),
    };
  }

  const issues = issuesForStory(parsed.data);

  return {
    request: parsed.data,
    issues: issues.map((issue) => `${issue.code}: ${issue.message}`),
  };
}

export interface FramePlan {
  readonly request: FrameRequest | null;
  readonly issues: string[];
}

/** The frame boundary: parse, check forms, check the body layout. Never throws. */
export function planFrame(input: unknown): FramePlan {
  const parsed = frameRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      request: null,
      issues: zodIssues(parsed.error).map((issue) => `${issue.code}: ${issue.message}`),
    };
  }

  const issues = issuesForFrame(parsed.data);

  return {
    request: parsed.data,
    issues: issues.map((issue) => `${issue.code}: ${issue.message}`),
  };
}

/**
 * Compile one recipe form. `steps` is how many unit scales the zone costs; the
 * body layout decides it, the story never does.
 */
export function compileStory(request: StoryRequest, steps = 0): BuiltStory {
  const parsed = storyRequestSchema.safeParse(request);
  if (!parsed.success) throw new StorySpecError(zodIssues(parsed.error));

  const issues = issuesForStory(parsed.data);
  if (issues.length > 0) throw new StorySpecError(issues);

  const definition = STORY_DEFINITIONS[parsed.data.story];
  const slots = definition.slots.parse(parsed.data.slots);
  const base = definition.chooseUnit?.(slots) ?? definition.unitScale;
  const unitScale = stepDown(base, steps);
  const unit = UNIT_STYLES[unitScale];
  const form = definition.build(slots, unit);
  const count = definition.count(slots);

  return {
    form,
    story: parsed.data.story,
    variant: parsed.data.variant,
    key: `${parsed.data.story}/${parsed.data.variant}/${unitScale}/${String(count)}`,
    placement: definition.placement,
    unitScale,
    fit: definition.fit,
    count,
  };
}

const countOf = (slots: unknown): number => {
  if (typeof slots !== 'object' || slots === null) return 0;

  const record = slots as Record<string, unknown>;
  if (Array.isArray(record.cards)) return record.cards.length;

  const comparison = record.comparison;
  if (typeof comparison === 'object' && comparison !== null) {
    const objects = (comparison as Record<string, unknown>).objects;

    return Array.isArray(objects) ? objects.length : 0;
  }

  return 0;
};

/** Compile an author-mode form: the blocks own internals, the request selects. */
export function compileBlockForm(request: BlockFormRequest, steps = 0): BuiltStory {
  const issues = issuesForBlockForm(request);
  if (issues.length > 0) throw new StorySpecError(issues);

  const unitScale = stepDown('large', steps);
  const unit = UNIT_STYLES[unitScale];
  const slots =
    typeof request.slots === 'object' && request.slots !== null
      ? (request.slots as Record<string, unknown>)
      : {};
  const nodes = request.blocks
    .map((spec, index) => {
      const node = blockOf(spec.block)?.build(slots, unit, spec.params) ?? null;

      return node === null ? null : withReveal(node, index);
    })
    .filter((node): node is TreeNode => node !== null);

  if (nodes.length === 0) {
    throw new StorySpecError([{ code: 'form', message: 'a block form needs content' }]);
  }

  const [only] = nodes;
  const form = only !== undefined && nodes.length === 1 ? only : stack(nodes, { gap: 16, width: 'fill' });
  const count = countOf(slots);

  return {
    form,
    story: null,
    variant: 'blocks',
    key: `blocks/${request.blocks.map((spec) => spec.block).join('+')}/${unitScale}/${String(count)}`,
    placement: MULTI_PLACEMENT,
    unitScale,
    fit: 'count-first',
    count,
  };
}

export function compileForm(request: FormRequest, steps = 0): BuiltStory {
  if (isRelationForm(request)) throw new StorySpecError([
    { code: 'form', message: 'a relation form is compiled by compileRelation, not compileForm' },
  ]);

  return isBlockForm(request) ? compileBlockForm(request, steps) : compileStory(request, steps);
}

/** A relation as a frame form: the module owns the tree, the zone owns the size. */
export function compileRelation(
  request: RelationFormRequestSchema,
  steps = 0,
  fill = false,
): BuiltStory {
  const unitScale = stepDown(request.unit ?? RELATION_UNIT, steps);
  const built = composeRelation(request, unitScale, fill);

  return {
    form: built.tree,
    story: null,
    variant: `${request.relation}/${request.variant}`,
    key: built.key,
    placement: MULTI_PLACEMENT,
    unitScale,
    fit: 'count-first',
    count: built.count,
  };
}

/** One text line under a wide form: a neighbour, not a stretch. */
const supportLine = (value: string, unitScale: UnitScale): TreeNode =>
  stack([text(value, UNIT_STYLES[unitScale].note, { color: 'muted', align: 'center', maxLines: 2 })], {
    justify: 'center',
    width: 'fill',
  });

const supportOf = (frame: FrameRequest): string | undefined => {
  const [only] = frame.forms;

  return frame.forms.length === 1 && only !== undefined && isRelationForm(only)
    ? only.support
    : undefined;
};

const frameKeyFor = (layout: BodyLayout): string => {
  if (layout.kind === 'rows') return `rows${String(layout.count)}`;
  if (layout.kind === 'single') return 'single';

  return layout.kind;
};

export function compileFrame(request: FrameRequest): BuiltFrame {
  const parsed = frameRequestSchema.safeParse(request);
  if (!parsed.success) throw new StorySpecError(zodIssues(parsed.error));

  const issues = issuesForFrame(parsed.data);
  if (issues.length > 0) throw new StorySpecError(issues);

  const frame = parsed.data;
  const support = supportOf(frame);
  const layout = layoutOf(frame);
  const steps = stepsFor(layout);
  /* One form in the band is a panel: its surface may grow to the band edges. */
  const alone = layout.kind === 'single' && support === undefined;
  const forms = frame.forms.map((form) =>
    isRelationForm(form) ? compileRelation(form, steps, alone) : compileForm(form, steps),
  );
  const firstRequest = frame.forms[0];
  const definition =
    firstRequest === undefined || isBlockForm(firstRequest) || isRelationForm(firstRequest)
      ? undefined
      : STORY_DEFINITIONS[firstRequest.story];
  const first = forms[0];
  if (first === undefined) throw new StorySpecError([{ code: 'frame', message: 'a frame needs a form' }]);

  const bodyTrees = [
    ...forms.map((form) => form.form),
    ...(support === undefined ? [] : [supportLine(support, first.unitScale)]),
  ];

  /* A caption belongs to the form it explains: one centred group, not two zones. */
  const body =
    support === undefined
      ? buildBody(bodyTrees, layout)
      : stack(bodyTrees, { gap: UNIT_STYLES[first.unitScale].gap, width: 'fill', justify: 'center' });

  const tree =
    definition?.fullBleed === true
      ? first.form
      : buildFrame(frame.frameTitle, body, frame.footer);

  return {
    tree,
    forms,
    layout,
    placement: forms.length === 1 ? first.placement : MULTI_PLACEMENT,
    key:
      forms.length === 1
        ? first.key
        : `${frameKeyFor(layout)}:${forms.map((form) => form.key).join('+')}`,
    frameTitle: frame.frameTitle,
    footer: frame.footer,
  };
}
