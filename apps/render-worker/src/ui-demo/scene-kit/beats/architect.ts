import { z } from 'zod';
import { UI_THEME_IDS } from '../themes.js';
import { spacingSchema, treeNodeSchema, treeIssues, type TreeNode } from '../tree/schema.js';
import { TYPE_SCALE } from '../typography.js';
import { fitThesis, THESIS_FILL } from './compile.js';
import { beatPlanSchema, thesisPlanSchema, type BeatPlan, type ShelfPlan } from './plan.js';
import { CANVAS } from '../platform.js';

/**
 * Two-stage beat pipeline:
 * 1. Architect writes only the skeleton: theme, thesis, shelves and the kind +
 *    intent of each block shelf. No tree nodes, no colours, no coordinates.
 * 2. Detailer fills every block shelf with a tree subtree in the frame
 *    vocabulary. Builder is deterministic: assembleBeatPlan + compileBeat.
 */

export const BEAT_BLOCK_KINDS = [
  'panel',
  'list',
  'tiles',
  'cards',
  'prompt',
  'selection',
  'guide',
  'anchor',
] as const;

export type BeatBlockKind = (typeof BEAT_BLOCK_KINDS)[number];

const shareSchema = z.number().min(0.05).max(1.5);
const alignSchema = z.enum(['start', 'center', 'end', 'stretch']);
const justifySchema = z.enum(['start', 'center', 'end', 'between']);

export const architectShelfSchema = z.discriminatedUnion('role', [
  z.object({ share: shareSchema, role: z.literal('air') }),
  z.object({ share: shareSchema, role: z.literal('thesis') }),
  z.object({
    share: shareSchema,
    role: z.literal('block'),
    kind: z.enum(BEAT_BLOCK_KINDS),
    intent: z.string().min(1).max(240),
    align: alignSchema.optional(),
    justify: justifySchema.optional(),
    padding: spacingSchema.optional(),
    paddingX: spacingSchema.optional(),
    paddingY: spacingSchema.optional(),
  }),
]);

export const architectPlanSchema = z
  .object({
    id: z.string().min(1).max(64),
    themeId: z.enum(UI_THEME_IDS),
    thesis: thesisPlanSchema,
    shelves: z.array(architectShelfSchema).min(2).max(9),
  })
  .superRefine((plan, context) => {
    const theses = plan.shelves.filter((shelf) => shelf.role === 'thesis');
    if (theses.length !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['shelves'],
        message: `a beat plan needs exactly one thesis shelf, got ${String(theses.length)}`,
      });
    }
    const blocks = plan.shelves.filter((shelf) => shelf.role === 'block');
    if (blocks.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['shelves'],
        message: 'a beat plan needs at least one block shelf',
      });
    }
    const total = plan.shelves.reduce((sum, shelf) => sum + shelf.share, 0);
    if (Math.abs(total - 1) > 0.12) {
      context.addIssue({
        code: 'custom',
        path: ['shelves'],
        message: `shelf shares must add up to about 1, got ${total.toFixed(2)}`,
      });
    }
    const first = plan.shelves[0];
    const last = plan.shelves[plan.shelves.length - 1];
    if (first?.role === 'block' || last?.role === 'block') {
      context.addIssue({
        code: 'custom',
        path: ['shelves'],
        message: 'a block shelf never sits at the very top or bottom: leave air shelves',
      });
    }
  });

export type ArchitectShelf = z.infer<typeof architectShelfSchema>;
export type ArchitectPlan = z.infer<typeof architectPlanSchema>;

export const detailerBlocksSchema = z.object({
  blocks: z.record(z.string(), treeNodeSchema),
});

export type DetailerBlocks = z.infer<typeof detailerBlocksSchema>;

export class BeatAssemblyError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(issues.join('; '));
    this.name = 'BeatAssemblyError';
    this.issues = issues;
  }
}

/**
 * Merge the architect skeleton with the detailer blocks into one BeatPlan.
 * Keys of `blocks` are string shelf indices of the architect plan.
 */
export function assembleBeatPlan(architect: ArchitectPlan, blocks: Readonly<Record<string, TreeNode>>): BeatPlan {
  const plan = architectPlanSchema.parse(architect);
  const issues: string[] = [];
  const used = new Set<string>();

  const shelves: ShelfPlan[] = plan.shelves.map((shelf, index) => {
    if (shelf.role !== 'block') {
      return { share: shelf.share, role: shelf.role };
    }
    const key = String(index);
    const block = blocks[key];
    if (block === undefined) {
      issues.push(`shelf ${key} (${shelf.kind}) has no block`);
      return { share: shelf.share, role: 'air' };
    }
    used.add(key);
    for (const issue of treeIssues(block)) issues.push(`shelf ${key}: ${issue}`);
    return {
      share: shelf.share,
      role: 'block',
      align: shelf.align ?? 'stretch',
      justify: shelf.justify ?? 'center',
      padding: shelf.padding ?? 0,
      ...(shelf.paddingX === undefined ? {} : { paddingX: shelf.paddingX }),
      ...(shelf.paddingY === undefined ? {} : { paddingY: shelf.paddingY }),
      block,
    };
  });

  for (const key of Object.keys(blocks)) {
    if (!used.has(key)) issues.push(`block "${key}" does not belong to a block shelf`);
  }
  if (issues.length > 0) throw new BeatAssemblyError(issues);

  const merged = beatPlanSchema.safeParse({ thesis: plan.thesis, shelves });
  if (!merged.success) {
    throw new BeatAssemblyError(merged.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  return merged.data;
}

export interface ArchitectIssue {
  readonly level: 'error' | 'warning';
  readonly rule: string;
  readonly message: string;
}

const MIN_SHELF_SHARE = 0.05;

function minimumThesisShare(plan: ArchitectPlan): number {
  const fit = fitThesis(plan.thesis.lines, CANVAS.width * THESIS_FILL);
  const scale = TYPE_SCALE[fit.token as keyof typeof TYPE_SCALE];
  const plateLines = plan.thesis.plate === 'accent' ? 1 : plan.thesis.lines.filter((line) => line.plate === 'accent').length;
  return (plan.thesis.lines.length * fit.fontSize * scale.lineHeight + plateLines * 24) / CANVAS.height + 0.005;
}

/**
 * Deterministic geometry repair: the architect model often under-sizes the thesis
 * shelf or puts an anchor too close to the bottom. Builder borrows share from the
 * nearest air shelf and keeps the order; the plan stays proportional.
 */
export function normalizeArchitectPlan(input: ArchitectPlan): { plan: ArchitectPlan; repairs: string[] } {
  const base = architectPlanSchema.parse(input);
  const shelves = base.shelves.map((shelf) => ({ ...shelf }));
  const repairs: string[] = [];

  const ensureMin = (index: number, minimum: number, label: string): void => {
    const shelf = shelves[index];
    if (shelf === undefined) return;
    const total = shelves.reduce((sum, entry) => sum + entry.share, 0);
    if (shelf.share / total >= minimum) return;
    const delta = minimum * total - shelf.share;
    if (delta < 0.005) return;
    let taken = 0;
    const donors = shelves
      .map((entry, donorIndex) => ({ entry, donorIndex }))
      .filter(({ entry, donorIndex }) => donorIndex !== index && entry.role === 'air' && entry.share > MIN_SHELF_SHARE)
      .sort((left, right) => right.entry.share - left.entry.share);
    for (const donor of donors) {
      if (taken >= delta - 1e-9) break;
      const available = donor.entry.share - MIN_SHELF_SHARE;
      const part = Math.min(available, delta - taken);
      donor.entry.share -= part;
      taken += part;
    }
    shelf.share += taken;
    repairs.push(`${label}: share ${(shelf.share - taken).toFixed(2)} -> ${shelf.share.toFixed(2)} (borrowed ${taken.toFixed(2)} from air)`);
  };

  const wideKinds = new Set(['panel', 'list', 'guide', 'prompt', 'cards']);
  shelves.forEach((shelf, index) => {
    if (shelf.role !== 'block' || !wideKinds.has(shelf.kind)) return;
    const side = shelf.paddingX ?? shelf.padding ?? 0;
    if (side >= 24) return;
    const vertical = shelf.paddingY ?? shelf.padding ?? 0;
    shelf.paddingX = 32;
    shelf.paddingY = vertical;
    repairs.push(`side padding: ${shelf.kind} shelf ${String(index)} paddingX ${String(side)} -> 32`);
  });

  const thesisIndex = shelves.findIndex((shelf) => shelf.role === 'thesis');
  if (thesisIndex >= 0) ensureMin(thesisIndex, minimumThesisShare(base), 'thesis');

  shelves.forEach((shelf, index) => {
    if (shelf.role === 'block' && shelf.kind === 'anchor') ensureMin(index, 0.16, `anchor shelf ${String(index)}`);
  });

  const lastBlock = shelves.map((shelf) => shelf.role).lastIndexOf('block');
  if (lastBlock >= 0) {
    const total = shelves.reduce((sum, shelf) => sum + shelf.share, 0);
    const prefix = shelves.slice(0, lastBlock + 1).reduce((sum, shelf) => sum + shelf.share, 0);
    if (prefix / total > 0.9) {
      const target = 0.9;
      let excess = (prefix / total - target) * total;
      const trailing = shelves.findIndex((shelf, index) => index > lastBlock && shelf.role === 'air');
      if (trailing >= 0) {
        let moved = 0;
        for (let index = lastBlock; index >= 0 && moved < excess - 1e-9; index -= 1) {
          const shelf = shelves[index];
          if (shelf === undefined || shelf.role !== 'air') continue;
          const available = shelf.share - MIN_SHELF_SHARE;
          const part = Math.min(available, excess - moved);
          shelf.share -= part;
          moved += part;
        }
        const trailingShelf = shelves[trailing];
        if (trailingShelf !== undefined) trailingShelf.share += moved;
        excess = moved;
        if (moved > 1e-9) repairs.push(`bottom: moved ${moved.toFixed(2)} of air below the last block to keep the frame above 90%`);
      }
    }
  }

  const parsed = architectPlanSchema.safeParse({ ...base, shelves });
  if (!parsed.success) return { plan: base, repairs: [...repairs, 'repair skipped: plan became invalid'] };
  return { plan: parsed.data, repairs };
}

/** Geometry checks run after the model answers and before the Detailer sees the plan. */
export function checkArchitectPlan(plan: ArchitectPlan): ArchitectIssue[] {
  const issues: ArchitectIssue[] = [];
  const pushed = new Set<string>();
  const note = (level: ArchitectIssue['level'], rule: string, message: string): void => {
    const key = `${rule}:${message}`;
    if (pushed.has(key)) return;
    pushed.add(key);
    issues.push({ level, rule, message });
  };

  const normalized = normalizeArchitectPlan(plan).plan;
  const total = normalized.shelves.reduce((sum, shelf) => sum + shelf.share, 0);
  const fit = fitThesis(normalized.thesis.lines, CANVAS.width * THESIS_FILL);
  const lineHeight = TYPE_SCALE[fit.token as keyof typeof TYPE_SCALE].lineHeight;
  const plateLines = normalized.thesis.plate === 'accent' ? 1 : normalized.thesis.lines.filter((line) => line.plate === 'accent').length;
  const neededThesis = (normalized.thesis.lines.length * fit.fontSize * lineHeight + plateLines * 24) / CANVAS.height;

  let cursor = 0;
  for (const shelf of normalized.shelves) {
    const top = cursor / total;
    cursor += shelf.share;
    const bottom = cursor / total;

    if (shelf.role === 'thesis' && shelf.share / total < neededThesis - 0.003) {
      note(
        'error',
        'thesis-share',
        `thesis (${String(normalized.thesis.lines.length)} line(s), ${fit.token}) needs share ≥ ${neededThesis.toFixed(2)}, got ${(shelf.share / total).toFixed(2)}`,
      );
    }
    if (shelf.role !== 'block') continue;
    if (shelf.kind === 'anchor' && shelf.share / total < 0.1) {
      note('error', 'anchor-share', `anchor shelf needs share ≥ 0.10 for the object to breathe, got ${(shelf.share / total).toFixed(2)}`);
    }
    if (top < 0.3) {
      note('warning', 'shelf-top', `${shelf.kind} starts at ${String(Math.round(top * 100))}%; the thesis needs the top third`);
    }
    if (bottom > 0.9) {
      note('error', 'shelf-bottom', `${shelf.kind} ends at ${String(Math.round(bottom * 100))}%; keep the bottom 10% empty for platform UI`);
    }
    if (shelf.kind === 'anchor' && shelf.align === undefined) {
      note('warning', 'anchor-align', 'anchor should declare align start/center/end/stretch to pick its corner');
    }
    if ((shelf.kind === 'panel' || shelf.kind === 'list' || shelf.kind === 'guide' || shelf.kind === 'prompt') && shelf.align !== 'stretch') {
      note('warning', 'bleed', `${shelf.kind}: wide surfaces bleed edge to edge, set align "stretch" and padding 0`);
    }
  }

  const blockShelves = plan.shelves.filter((shelf) => shelf.role === 'block');
  const hasAnchor = blockShelves.some((shelf) => shelf.kind === 'anchor');
  if (!hasAnchor && blockShelves.length === 1) {
    note('warning', 'anchor', 'a single-block beat reads livelier with an anchor shelf (3D object or emoji)');
  }
  const airShare = plan.shelves.filter((shelf) => shelf.role === 'air').reduce((sum, shelf) => sum + shelf.share, 0) / total;
  if (airShare < 0.25) {
    note('warning', 'air', `air is ${String(Math.round(airShare * 100))}% of the frame; reference beats keep 30-60%`);
  }

  const thesisLines = plan.thesis.lines.length;
  if (thesisLines > 2) {
    note('warning', 'thesis-lines', 'more than two thesis lines competes with the content');
  }

  return issues;
}
