import { z } from 'zod';
import {
  FRAME_BLOCK_COUNTS,
  framePlanSchema,
  type FrameBand,
  type FrameBlockItem,
  type FrameItem,
  type FramePlan,
} from '@peertoreel/contracts';
import { treeNodeSchema, treeIssues } from '../tree/schema.js';
import { composeRelation, RelationSpecError } from '../relations/registry.js';
import { compositeIconList, compileCompositeNode } from './composite.js';
import type {
  ResolvedFrameBand,
  ResolvedFrameItem,
  ResolvedFramePlan,
  ResolvedFrameShelf,
} from './plan.js';

/**
 * Free frame pipeline:
 * 1. Architect writes the composition inside the 3/10/3 frame skeleton:
 *    header thesis, body shelves, footer anchor/caption, plus block intents,
 *    relation calls and decor. No archetype, no tree nodes.
 * 2. Detailer fills every block item with a tree subtree and every relation
 *    item with relation slots. Builder is deterministic: assembleFramePlan +
 *    compileBeat.
 */

export { framePlanSchema, type FramePlan };

export const detailerFillSchema = z.object({
  blocks: z.record(z.string(), treeNodeSchema).default({}),
  relations: z.record(z.string(), z.record(z.string(), z.unknown())).default({}),
});

export type DetailerFill = z.infer<typeof detailerFillSchema>;

export class BeatAssemblyError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(issues.join('; '));
    this.name = 'BeatAssemblyError';
    this.issues = issues;
  }
}

function planItems(plan: FramePlan): FrameItem[] {
  return [
    ...plan.header.items,
    ...plan.body.shelves.flatMap((shelf) => shelf.items),
    ...plan.footer.items,
  ];
}

export function contentItemIds(plan: FramePlan): { blocks: string[]; relations: string[] } {
  const blocks: string[] = [];
  const relations: string[] = [];
  for (const item of planItems(plan)) {
    if (item.type === 'block') blocks.push(item.id);
    if (item.type === 'relation') relations.push(item.id);
  }
  return { blocks, relations };
}

export function planCompositeIconList(plan: FramePlan): string[] {
  const out: string[] = [];
  for (const item of planItems(plan)) {
    if (item.type === 'composite') compositeIconList(item.blueprint, out);
  }
  return out;
}

function blueprintFamily(node: import('@peertoreel/contracts').CompositeNode): string {
  switch (node.type) {
    case 'card':
      return 'composite-card';
    case 'badge':
      return 'tags';
    case 'icon':
      return 'icons';
    case 'text':
      return 'text';
    case 'line':
      return 'rule';
    case 'spacer':
      return 'gap';
    case 'grid':
      return 'scatter';
    case 'overlay':
      return 'overlay';
    case 'row':
    case 'stack': {
      const types = node.children.map((child) => child.type);
      if (types.every((type) => type === 'badge')) return 'tags';
      if (types.every((type) => type === 'icon')) return 'icons';
      if (types.some((type) => type === 'badge') && types.some((type) => type === 'spacer')) return 'scatter';
      return `flow:${types.join('+')}`;
    }
  }
}

/** Coarse visual family of the footer; used to prevent one footer template in a series. */
export function footerFamily(plan: FramePlan): string {
  return plan.footer.items
    .map((item) => {
      if (item.type === 'text') return `text:${item.role}`;
      if (item.type === 'decor') return `decor:${item.shape}`;
      if (item.type === 'block') return `block:${item.kind}`;
      if (item.type === 'relation') return `relation:${item.relation}`;
      if (item.type === 'composite') return blueprintFamily(item.blueprint);
      return item.type;
    })
    .join('+');
}

export function collectPlanCompositeIcons(plan: FramePlan): Set<string> {
  return new Set(planCompositeIconList(plan));
}

function assembleItem(
  item: FrameItem,
  fill: DetailerFill,
  issues: string[],
  used: { blocks: Set<string>; relations: Set<string> },
): ResolvedFrameItem {
  if (item.type === 'thesis') return { item };
  if (item.type === 'text') return { item };
  if (item.type === 'decor') return { item };
  if (item.type === 'composite') {
    try {
      const node = compileCompositeNode(item.blueprint);
      for (const issue of treeIssues(node)) issues.push(`item "${item.id}": ${issue}`);
      return { item, node };
    } catch (error: unknown) {
      issues.push(`item "${item.id}": ${error instanceof Error ? error.message : String(error)}`);
      return { item, node: { type: 'spacer' } };
    }
  }
  if (item.type === 'block') {
    const node = fill.blocks[item.id];
    if (node === undefined) {
      issues.push(`item "${item.id}" (block ${item.kind}) has no block subtree`);
      return { item, node: { type: 'spacer' } };
    }
    used.blocks.add(item.id);
    for (const issue of treeIssues(node)) issues.push(`item "${item.id}": ${issue}`);
    return { item, node };
  }

  const slots = fill.relations[item.id];
  if (slots === undefined) {
    issues.push(`item "${item.id}" (relation ${item.relation}/${item.variant}) has no slots`);
    return { item, node: { type: 'spacer' } };
  }
  used.relations.add(item.id);
  try {
    const built = composeRelation({ relation: item.relation, variant: item.variant, slots });
    return { item, node: built.tree };
  } catch (error: unknown) {
    issues.push(
      error instanceof RelationSpecError
        ? `item "${item.id}": ${error.message}`
        : `item "${item.id}": ${error instanceof Error ? error.message : String(error)}`,
    );
    return { item, node: { type: 'spacer' } };
  }
}

function assembleBand(
  bandInput: FrameBand,
  fill: DetailerFill,
  issues: string[],
  used: { blocks: Set<string>; relations: Set<string> },
): ResolvedFrameBand {
  const { items, ...rest } = bandInput;
  return { band: rest, items: items.map((item) => assembleItem(item, fill, issues, used)) };
}

/**
 * Merge the free plan with the detailer's block subtrees and relation slots.
 * Block and relation keys are plan item ids; missing or extra keys are errors.
 */
export function assembleFramePlan(planInput: FramePlan, fillInput: DetailerFill): ResolvedFramePlan {
  const plan = framePlanSchema.parse(planInput);
  const fill = detailerFillSchema.parse(fillInput);
  const issues: string[] = [];
  const used = { blocks: new Set<string>(), relations: new Set<string>() };

  const header = assembleBand(plan.header, fill, issues, used);
  const body: ResolvedFrameShelf[] = plan.body.shelves.map((shelf) => {
    const { items, ...rest } = shelf;
    return {
      shelf: rest,
      items: items.map((item) => assembleItem(item, fill, issues, used)),
    };
  });
  const footer = assembleBand(plan.footer, fill, issues, used);

  const compositeIds = new Set(
    planItems(plan)
      .filter((item) => item.type === 'composite')
      .map((item) => item.id),
  );
  for (const key of Object.keys(fill.blocks)) {
    if (!used.blocks.has(key) && !compositeIds.has(key)) {
      issues.push(`block "${key}" does not match a block item id`);
    }
  }
  for (const key of Object.keys(fill.relations)) {
    if (!used.relations.has(key)) issues.push(`relation "${key}" does not match a relation item id`);
  }
  if (issues.length > 0) throw new BeatAssemblyError(issues);

  return { id: plan.id, themeId: plan.themeId, thesis: plan.thesis, header, body, footer };
}

export interface FramePlanIssue {
  readonly level: 'error' | 'warning';
  readonly rule: string;
  readonly message: string;
}

/** Deterministic repair: body shelf shares are rescaled to sum to 1. */
export function normalizeFramePlan(input: FramePlan): { plan: FramePlan; repairs: string[] } {
  const base = framePlanSchema.parse(input);
  const total = base.body.shelves.reduce((sum, shelf) => sum + shelf.share, 0);
  if (total <= 0 || Math.abs(total - 1) <= 0.02) return { plan: base, repairs: [] };
  const shelves = base.body.shelves.map((shelf) => ({
    ...shelf,
    share: Math.round((shelf.share / total) * 100) / 100,
  }));
  const parsed = framePlanSchema.safeParse({ ...base, body: { shelves } });
  if (!parsed.success) return { plan: base, repairs: ['share repair skipped: plan became invalid'] };
  return { plan: parsed.data, repairs: [`body shares ${total.toFixed(2)} -> 1.00`] };
}

/** Structural checks after the model answers; taste belongs to Critic and lint. */
export function checkFramePlan(planInput: FramePlan): FramePlanIssue[] {
  const plan = normalizeFramePlan(planInput).plan;
  const issues: FramePlanIssue[] = [];
  const note = (level: FramePlanIssue['level'], rule: string, message: string): void => {
    issues.push({ level, rule, message });
  };

  if (plan.footer.items.length === 0) {
    note('error', 'footer', 'the footer band is empty: add text, tags, icons, composite, selection or anchor to the footer');
  }
  for (const shelf of plan.body.shelves) {
    if (shelf.items.length === 0) note('warning', `empty-shelf:${shelf.id}`, 'empty body shelf adds air');
    const rowShelves = shelf.flow === 'row' && shelf.items.length > 1;
    if (rowShelves && shelf.items.some((item) => item.share === undefined)) {
      note('warning', `row:${shelf.id}`, 'a row shelf with several items should set item shares');
    }
    if (rowShelves) {
      const total = shelf.items.reduce((sum, item) => sum + (item.share ?? 1), 0);
      for (const item of shelf.items) {
        if (item.type !== 'block' && item.type !== 'relation') continue;
        const ratio = (item.share ?? 1) / total;
        if (ratio < 0.34) {
          note(
            'error',
            `narrow:${shelf.id}:${item.id}`,
            `row item "${item.id}" takes only ${(ratio * 100).toFixed(0)}% of the shelf; give it at least ~40% or move it to a stack shelf`,
          );
        }
      }
    }
  }
  const allItems = planItems(plan);
  const blockItems = allItems.filter((item): item is FrameBlockItem => item.type === 'block');
  for (const item of blockItems) {
    const range = FRAME_BLOCK_COUNTS[item.kind];
    const count = item.count ?? range.min;
    if (count < range.min || count > range.max) {
      note('error', `count:${item.id}`, `${item.kind} allows ${String(range.min)}..${String(range.max)} items, got ${String(count)}`);
    }
  }
  return issues;
}
