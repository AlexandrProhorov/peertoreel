import { z } from 'zod';

/**
 * Beat pipeline contracts: topic -> beat briefs (series) -> architect fill ->
 * critic verdict. The frame tree itself stays in the renderer; these payloads
 * carry only plan-level data and text.
 */

export const BEAT_THEME_IDS = ['studio-dark', 'studio-light', 'studio-lime'] as const;

export type BeatThemeId = (typeof BEAT_THEME_IDS)[number];

/** Spacing steps shared by the plan, the architect shelf and the frame tree. */
export const FRAME_SPACING = [0, 4, 8, 12, 16, 22, 24, 32, 48, 64] as const;

export const frameSpacingSchema = z
  .number()
  .int()
  .refine((value) => (FRAME_SPACING as readonly number[]).includes(value), {
    message: `spacing must be one of ${FRAME_SPACING.join('/')}`,
  });

export const thesisSegmentSchema = z.object({
  text: z.string().min(1).max(28),
  accent: z.boolean().optional(),
});

export const thesisLineSchema = z
  .object({
    segments: z.array(thesisSegmentSchema).min(1).max(4),
    /** A per-line accent plate paints the line as a full-width pill. */
    plate: z.enum(['none', 'accent']).default('none'),
  })
  .superRefine((line, context) => {
    const length = line.segments.reduce((sum, segment) => sum + segment.text.length, 0);
    if (length > 28) {
      context.addIssue({
        code: 'custom',
        path: ['segments'],
        message: `thesis line is limited to 28 characters, got ${String(length)}`,
      });
    }
  });

export const thesisPlanSchema = z.object({
  lines: z.array(thesisLineSchema).min(1).max(3),
  align: z.enum(['center', 'left']).default('center'),
  /** Paint the whole thesis as a plate; `accent` is the lime pill of the reference. */
  plate: z.enum(['none', 'accent']).default('none'),
});

export type ThesisLine = z.infer<typeof thesisLineSchema>;
export type ThesisPlan = z.infer<typeof thesisPlanSchema>;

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
    padding: frameSpacingSchema.optional(),
    paddingX: frameSpacingSchema.optional(),
    paddingY: frameSpacingSchema.optional(),
  }),
]);

export const architectPlanSchema = z
  .object({
    id: z.string().min(1).max(64),
    themeId: z.enum(BEAT_THEME_IDS),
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

/** Architect-fill: chosen archetype, theme, thesis and one intent per block shelf. */
export const architectFillSchema = z.object({
  archetypeId: z.string().min(1).max(64),
  themeId: z.enum(BEAT_THEME_IDS),
  thesis: thesisPlanSchema,
  intents: z.record(z.string(), z.string().min(1).max(240)),
});

export type ArchitectFill = z.infer<typeof architectFillSchema>;

export const beatBriefSchema = z.object({
  id: z.string().min(1).max(64),
  thesis: z.string().min(1).max(300),
  object: z.string().min(1).max(120),
  facts: z.array(z.string().min(1).max(200)).min(1).max(10),
  themeHint: z.enum(BEAT_THEME_IDS).optional(),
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

/** Topic stage input: raw notes and constraints; the beats stage shapes them into a series brief. */
export const topicBriefSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(160),
  angle: z.string().min(1).max(240).optional(),
  facts: z.array(z.string().min(1).max(240)).min(3).max(12),
  beatsCount: z.number().int().min(3).max(8).default(6),
  must: z.array(z.string().min(1).max(160)).max(8).default([]),
  never: z.array(z.string().min(1).max(160)).max(8).default([]),
});

export type TopicBrief = z.infer<typeof topicBriefSchema>;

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

export type CriticIssue = z.infer<typeof criticIssueSchema>;
export type CriticResult = z.infer<typeof criticSchema>;
