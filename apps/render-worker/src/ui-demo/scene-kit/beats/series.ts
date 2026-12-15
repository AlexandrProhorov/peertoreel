import { z } from 'zod';
import { UI_THEME_IDS } from '../themes.js';
import { architectPlanSchema, type ArchitectPlan } from './architect.js';
import { archetypeById, type BeatArchetype } from './archetypes.js';
import { thesisPlanSchema } from './plan.js';

export const beatBriefSchema = z.object({
  id: z.string().min(1).max(64),
  thesis: z.string().min(1).max(300),
  object: z.string().min(1).max(120),
  facts: z.array(z.string().min(1).max(200)).min(2).max(10),
  themeHint: z.enum(UI_THEME_IDS).optional(),
  must: z.array(z.string().min(1).max(160)).max(8).default([]),
  never: z.array(z.string().min(1).max(160)).max(8).default([]),
});

export const seriesBriefSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(160),
  beats: z.array(beatBriefSchema).min(1).max(9),
});

export type BeatBrief = z.infer<typeof beatBriefSchema>;
export type SeriesBrief = z.infer<typeof seriesBriefSchema>;

/** Architect-fill: chosen archetype, theme, thesis and one intent per block shelf. */
export const architectFillSchema = z.object({
  archetypeId: z.string().min(1).max(64),
  themeId: z.enum(UI_THEME_IDS),
  thesis: thesisPlanSchema,
  intents: z.record(z.string(), z.string().min(1).max(240)),
});

export type ArchitectFill = z.infer<typeof architectFillSchema>;

export function blockShelfIndices(archetype: BeatArchetype): string[] {
  return archetype.shelves
    .map((shelf, index) => (shelf.role === 'block' ? String(index) : null))
    .filter((value): value is string => value !== null);
}

export class SeriesAssemblyError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(issues.join('; '));
    this.name = 'SeriesAssemblyError';
    this.issues = issues;
  }
}

/** Compose the full ArchitectPlan from the code-owned archetype and the model's fill. */
export function composeArchitectPlan(id: string, archetype: BeatArchetype, fill: ArchitectFill): ArchitectPlan {
  const expected = new Set(blockShelfIndices(archetype));
  const issues: string[] = [];
  for (const key of Object.keys(fill.intents)) {
    if (!expected.has(key)) issues.push(`intent "${key}" does not match a block shelf (expected: ${[...expected].join(', ')})`);
  }
  for (const key of expected) {
    if ((fill.intents[key] ?? '').trim().length === 0) issues.push(`block shelf ${key} has no intent`);
  }
  if (issues.length > 0) throw new SeriesAssemblyError(issues);

  const shelves = archetype.shelves.map((shelf, index) => {
    if (shelf.role !== 'block') return { share: shelf.share, role: shelf.role };
    const kind = shelf.kind;
    if (kind === undefined) throw new SeriesAssemblyError([`archetype ${archetype.id} shelf ${String(index)} has no kind`]);
    return {
      share: shelf.share,
      role: 'block' as const,
      kind,
      intent: fill.intents[String(index)] ?? '',
      ...(shelf.align === undefined ? {} : { align: shelf.align }),
      ...(shelf.justify === undefined ? {} : { justify: shelf.justify }),
      ...(shelf.padding === undefined ? {} : { padding: shelf.padding }),
      ...(shelf.paddingX === undefined ? {} : { paddingX: shelf.paddingX }),
      ...(shelf.paddingY === undefined ? {} : { paddingY: shelf.paddingY }),
    };
  });

  const parsed = architectPlanSchema.safeParse({ id, themeId: fill.themeId, thesis: fill.thesis, shelves });
  if (!parsed.success) {
    throw new SeriesAssemblyError(parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`));
  }
  return parsed.data;
}

export const criticIssueSchema = z.object({
  beatId: z.string().min(1).max(64),
  kind: z.enum(['fact', 'repeat', 'logic', 'length', 'text']),
  message: z.string().min(1).max(240),
});

export const criticSchema = z
  .object({
    verdict: z.enum(['accept', 'revise']),
    issues: z.array(criticIssueSchema).max(12),
  })
  .superRefine((result, context) => {
    if (result.verdict === 'revise' && result.issues.length === 0) {
      context.addIssue({ code: 'custom', path: ['issues'], message: 'revise needs at least one issue' });
    }
  });

export type CriticResult = z.infer<typeof criticSchema>;

export function archetypeSkeleton(archetype: BeatArchetype): unknown {
  return {
    id: archetype.id,
    title: archetype.title,
    blockShelves: archetype.shelves
      .map((shelf, index) => ({ shelf, index }))
      .filter(({ shelf }) => shelf.role === 'block')
      .map(({ shelf, index }) => ({ index, kind: shelf.kind, hint: shelf.hint })),
  };
}

export function requireArchetype(id: string): BeatArchetype {
  const archetype = archetypeById(id);
  if (archetype === undefined) throw new Error(`Unknown archetype "${id}"`);
  return archetype;
}
