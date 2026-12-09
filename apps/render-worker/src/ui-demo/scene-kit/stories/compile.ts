import type { TreeNode } from '../tree/schema.js';
import { STORY_DEFINITIONS } from './definitions.js';
import {
  STORY_VARIANTS,
  storyRequestSchema,
  type StoryFit,
  type StoryName,
  type StoryPlacement,
  type StoryRequest,
} from './schema.js';
import { UNIT_STYLES, type UnitScale } from './units.js';

/**
 * The single story compiler.
 *
 * The model writes a story name, a variant and slots; this compiler parses the
 * slots, chooses the unit scale and placement from the story definition, and
 * builds the tree. There is no per-story branch in the caller and no tree from
 * the model.
 */

export type StoryIssueCode = 'schema' | 'variant' | 'capacity';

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
  readonly tree: TreeNode;
  readonly story: StoryName;
  readonly variant: string;
  readonly key: string;
  readonly placement: StoryPlacement;
  readonly unitScale: UnitScale;
  readonly fit: StoryFit;
  readonly count: number;
}

export interface StoryPlan {
  readonly request: StoryRequest | null;
  readonly issues: string[];
}

function zodIssues(error: {
  readonly issues: ReadonlyArray<{ readonly path: PropertyKey[]; readonly message: string }>;
}): StoryIssue[] {
  return error.issues.slice(0, 8).map((issue) => ({
    code: 'schema',
    message: `${issue.path.map(String).join('.') || '$'}: ${issue.message}`,
  }));
}

function issuesFor(request: StoryRequest): StoryIssue[] {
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

/** The model boundary: parse, then check. Never throws. */
export function planStory(input: unknown): StoryPlan {
  const parsed = storyRequestSchema.safeParse(input);
  if (!parsed.success) {
    return {
      request: null,
      issues: zodIssues(parsed.error).map((issue) => `${issue.code}: ${issue.message}`),
    };
  }

  const issues = issuesFor(parsed.data);

  return {
    request: parsed.data,
    issues: issues.map((issue) => `${issue.code}: ${issue.message}`),
  };
}

export function compileStory(request: StoryRequest): BuiltStory {
  const parsed = storyRequestSchema.safeParse(request);
  if (!parsed.success) throw new StorySpecError(zodIssues(parsed.error));

  const issues = issuesFor(parsed.data);
  if (issues.length > 0) throw new StorySpecError(issues);

  const definition = STORY_DEFINITIONS[parsed.data.story];
  const slots = definition.slots.parse(parsed.data.slots);
  const unitScale = definition.chooseUnit?.(slots) ?? definition.unitScale;
  const unit = UNIT_STYLES[unitScale];
  const tree = definition.build(slots, unit);
  const count = definition.count(slots);

  return {
    tree,
    story: parsed.data.story,
    variant: parsed.data.variant,
    key: `${parsed.data.story}/${parsed.data.variant}/${unitScale}/${String(count)}`,
    placement: definition.placement,
    unitScale,
    fit: definition.fit,
    count,
  };
}
