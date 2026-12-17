import { z } from 'zod';
import { comparison } from '../scene-kit/relations/comparison.js';
import {
  composeDialogue,
  dialogue,
  dialogueCompositionSchema,
  validateDialogueComposition,
  type DialogueComposition,
  type DialoguePresetId,
} from '../scene-kit/relations/dialogue.js';
import { hierarchy } from '../scene-kit/relations/hierarchy.js';
import { quantity } from '../scene-kit/relations/quantity.js';
import type { RelationModule } from '../scene-kit/relations/relation.js';
import { sequence } from '../scene-kit/relations/sequence.js';
import { set } from '../scene-kit/relations/set.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';
import { TREE_PRESETS } from '../scene-kit/tree/style.js';

/**
 * The laboratory adapter: turn one planned frame into a tree.
 *
 * `dialogue` goes through the composition language; the other relations still
 * use their named variants until their own composition slices land. The adapter
 * is pure so replay and tests do not need a model or a browser.
 */

export type LabRelation =
  | 'dialogue'
  | 'set'
  | 'sequence'
  | 'comparison'
  | 'quantity'
  | 'hierarchy';

export interface LabFrame {
  readonly relation: LabRelation;
  readonly slots: Readonly<Record<string, unknown>>;
  readonly composition?: Partial<DialogueComposition> | undefined;
  readonly preset?: DialoguePresetId | undefined;
}

export interface LabComposed {
  readonly tree: TreeNode | null;
  readonly variant: string | null;
  readonly composition: DialogueComposition | null;
  readonly preset: DialoguePresetId | null;
  readonly issues: string[];
}

function describe(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '$'}: ${issue.message}`)
      .join('; ');
  }

  return error instanceof Error ? error.message : String(error);
}

function empty(issues: string[]): LabComposed {
  return { tree: null, variant: null, composition: null, preset: null, issues };
}

function failed(
  composition: DialogueComposition | null,
  preset: DialoguePresetId | null,
  issues: string[],
): LabComposed {
  return { tree: null, variant: null, composition, preset, issues };
}

function pickVariant<S>(relation: RelationModule<S>, slots: S): LabComposed {
  const issues: string[] = [];

  for (const [name, variant] of Object.entries(relation.variants)) {
    try {
      const tree = variant.compose(slots);
      const problems = [...treeIssues(tree), ...relation.contract(tree)];
      if (problems.length === 0) {
        return { tree, variant: name, composition: null, preset: null, issues: [] };
      }
      issues.push(`${name}: ${problems.join('; ')}`);
    } catch (error: unknown) {
      issues.push(`${name}: ${describe(error)}`);
    }
  }

  return failed(null, null, issues);
}

function withRelation<S>(relation: RelationModule<S>, slots: Record<string, unknown>): LabComposed {
  const parsed = relation.slots.safeParse(slots);
  if (!parsed.success) return empty([describe(parsed.error)]);

  return pickVariant(relation, parsed.data);
}

function describeComposition(
  composition: DialogueComposition,
  preset: DialoguePresetId,
): string {
  return `${preset}:${composition.orientation}/${composition.grouping}/${composition.connection}/${composition.distribution}`;
}

function composeDialogueFrame(frame: LabFrame): LabComposed {
  const parsed = dialogue.slots.safeParse(frame.slots);
  if (!parsed.success) return empty([describe(parsed.error)]);

  const compositionParsed = dialogueCompositionSchema.safeParse(frame.composition ?? {});
  if (!compositionParsed.success) return empty([describe(compositionParsed.error)]);

  const composition = compositionParsed.data;
  const preset = frame.preset ?? 'bubble';
  const issues = validateDialogueComposition(parsed.data, composition, TREE_PRESETS[preset]);

  if (issues.length > 0) {
    return failed(
      composition,
      preset,
      issues.map((issue) => `${issue.code}: ${issue.message}`),
    );
  }

  const built = composeDialogue(parsed.data, composition, preset);
  const problems = treeIssues(built.tree);
  if (problems.length > 0) return failed(composition, preset, problems);

  return {
    tree: built.tree,
    variant: describeComposition(composition, preset),
    composition,
    preset,
    issues: [],
  };
}

export function composeLabFrame(frame: LabFrame): LabComposed {
  if (frame.relation === 'dialogue') return composeDialogueFrame(frame);

  switch (frame.relation) {
    case 'set':
      return withRelation(set, frame.slots);
    case 'sequence':
      return withRelation(sequence, frame.slots);
    case 'comparison':
      return withRelation(comparison, frame.slots);
    case 'quantity':
      return withRelation(quantity, frame.slots);
    case 'hierarchy':
      return withRelation(hierarchy, frame.slots);
  }
}
