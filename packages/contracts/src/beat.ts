import { z } from 'zod';

/**
 * Beat pipeline contracts: topic -> beat briefs (series) -> free frame plan ->
 * detailer content -> critic verdict. The frame tree itself stays in the
 * renderer; these payloads carry plan-level composition and text.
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
  text: z.string().min(1).max(36),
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
    if (length > 36) {
      context.addIssue({
        code: 'custom',
        path: ['segments'],
        message: `thesis line is limited to 36 characters, got ${String(length)}`,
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

/** A free plan names block intents, never an archetype or a catalog entry. */
export const FRAME_BLOCK_KINDS = [
  'panel',
  'list',
  'tiles',
  'cards',
  'prompt',
  'selection',
  'guide',
  'anchor',
] as const;

export type FrameBlockKind = (typeof FRAME_BLOCK_KINDS)[number];

/** Legal item-count ranges per block kind; omitted count means the kind's default. */
export const FRAME_BLOCK_COUNTS: Record<FrameBlockKind, { readonly min: number; readonly max: number }> = {
  panel: { min: 1, max: 1 },
  list: { min: 2, max: 4 },
  tiles: { min: 4, max: 4 },
  cards: { min: 2, max: 5 },
  prompt: { min: 1, max: 1 },
  selection: { min: 1, max: 2 },
  guide: { min: 3, max: 4 },
  anchor: { min: 1, max: 2 },
};

/** Relations are the only ready-made semantic fragments a frame may call. */
export const FRAME_RELATION_IDS = [
  'orbit',
  'set',
  'sequence',
  'comparison',
  'hierarchy',
  'dialogue',
  'quantity',
] as const;

export type FrameRelationId = (typeof FRAME_RELATION_IDS)[number];

/** Visual taxonomy of beat frames. */
export const FRAME_CATEGORIES = ['explainer', 'visual-helper', 'relation-template'] as const;
export type FrameCategory = (typeof FRAME_CATEGORIES)[number];
export const FRAME_CATEGORY_TITLES: Record<FrameCategory, string> = {
  explainer: 'кадр-объясняльщик',
  'visual-helper': 'кадр-визуальный помогатор',
  'relation-template': 'кадр-отношение / трафарет',
};

/** Film-level semantic role; independent from the visual frame category. */
export const FILM_BEAT_ROLES = ['hook', 'text-beat', 'composite-beat', 'helper-beat'] as const;
export type FilmBeatRole = (typeof FILM_BEAT_ROLES)[number];

const shareSchema = z.number().min(0.05).max(10);
const alignSchema = z.enum(['start', 'center', 'end', 'stretch']);
const justifySchema = z.enum(['start', 'center', 'end', 'between']);
const slugSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'id must be a lowercase latin slug');

const itemLayout = {
  /** Share inside a row shelf; omitted keeps natural width. */
  share: shareSchema.optional(),
  align: alignSchema.optional(),
  justify: justifySchema.optional(),
  padding: frameSpacingSchema.optional(),
  paddingX: frameSpacingSchema.optional(),
  paddingY: frameSpacingSchema.optional(),
};

export const frameThesisItemSchema = z.object({
  id: slugSchema,
  type: z.literal('thesis'),
  ...itemLayout,
});

export const frameBlockItemSchema = z
  .object({
    id: slugSchema,
    type: z.literal('block'),
    kind: z.enum(FRAME_BLOCK_KINDS),
    intent: z.string().min(1).max(240),
    count: z.number().int().min(1).max(5).optional(),
    ...itemLayout,
  })
  .superRefine((item, context) => {
    if (item.count === undefined) return;
    const range = FRAME_BLOCK_COUNTS[item.kind];
    if (item.count < range.min || item.count > range.max) {
      context.addIssue({
        code: 'custom',
        path: ['count'],
        message: `${item.kind} count must be ${String(range.min)}..${String(range.max)}, got ${String(item.count)}`,
      });
    }
  });

export const frameRelationItemSchema = z.object({
  id: slugSchema,
  type: z.literal('relation'),
  relation: z.enum(FRAME_RELATION_IDS),
  variant: z.string().min(1).max(32),
  intent: z.string().min(1).max(240),
  ...itemLayout,
});

export const frameDecorItemSchema = z
  .object({
    id: slugSchema,
    type: z.literal('decor'),
    shape: z.enum(['rule', 'pill', 'gap']),
    text: z.string().min(1).max(24).optional(),
    ...itemLayout,
  })
  .superRefine((item, context) => {
    if (item.shape === 'pill' && item.text === undefined) {
      context.addIssue({ code: 'custom', path: ['text'], message: 'a pill decor needs text' });
    }
    if (item.shape !== 'pill' && item.text !== undefined) {
      context.addIssue({ code: 'custom', path: ['text'], message: 'only a pill decor takes text' });
    }
  });

export const COMPOSITE_TOKENS = ['poster', 'display', 'headline', 'card', 'body', 'caption'] as const;
export const COMPOSITE_COLORS = [
  'ink',
  'muted',
  'accent',
  'accentInk',
  'surface',
  'surfaceInk',
  'background',
  'signal',
  'alert',
] as const;

export type CompositeColor = (typeof COMPOSITE_COLORS)[number];
export type CompositeToken = (typeof COMPOSITE_TOKENS)[number];
export type CompositeAlign = 'start' | 'center' | 'end' | 'stretch';
export type CompositeJustify = 'start' | 'center' | 'end' | 'between';

export interface CompositeLayoutProps {
  readonly gap?: number;
  readonly align?: CompositeAlign;
  readonly justify?: CompositeJustify;
  readonly padding?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
  readonly grow?: number;
  readonly share?: number;
  readonly width?: 'fit' | 'fill';
  readonly maxWidth?: 25 | 50 | 75 | 100;
}

export interface CompositeStack extends CompositeLayoutProps {
  readonly type: 'stack';
  readonly children: readonly CompositeNode[];
}
export interface CompositeRow extends CompositeLayoutProps {
  readonly type: 'row';
  readonly children: readonly CompositeNode[];
}
export interface CompositeGrid extends CompositeLayoutProps {
  readonly type: 'grid';
  readonly columns?: number;
  readonly rows?: number;
  readonly children: readonly CompositeNode[];
}
export interface CompositeOverlay extends CompositeLayoutProps {
  readonly type: 'overlay';
  readonly place?: 'top' | 'center' | 'bottom';
  readonly children: readonly CompositeNode[];
}
export interface CompositeCard extends CompositeLayoutProps {
  readonly type: 'card';
  readonly layout?: 'stack' | 'row';
  readonly fill?: CompositeColor | 'none';
  readonly border?: boolean;
  readonly radius?: number;
  readonly children: readonly CompositeNode[];
}
export interface CompositeText {
  readonly type: 'text';
  readonly value: string;
  readonly token: CompositeToken;
  readonly weight?: 400 | 500 | 600 | 700 | 800;
  readonly color?: CompositeColor;
  readonly align?: 'left' | 'center' | 'right' | 'start' | 'end';
  readonly maxLines?: number;
  readonly wrap?: boolean;
}
export interface CompositeBadge {
  readonly type: 'badge';
  readonly value: string;
  readonly tone?: 'accent' | 'surface';
}
export interface CompositeIcon {
  readonly type: 'icon';
  readonly name?: string;
  readonly emoji?: string;
  readonly size: number | 'compact' | 'regular' | 'large' | 'xlarge';
}
export interface CompositeLine {
  readonly type: 'line';
  readonly color?: CompositeColor;
  readonly thickness?: number;
  readonly axis?: 'x' | 'y';
}
export interface CompositeSpacer {
  readonly type: 'spacer';
}

export type CompositeNode =
  | CompositeStack
  | CompositeRow
  | CompositeGrid
  | CompositeOverlay
  | CompositeCard
  | CompositeText
  | CompositeBadge
  | CompositeIcon
  | CompositeLine
  | CompositeSpacer;

const compositeColorSchema = z.enum(COMPOSITE_COLORS);
const compositeAlignSchema = z.enum(['start', 'center', 'end', 'stretch']);
const compositeJustifySchema = z.enum(['start', 'center', 'end', 'between']);
const compositeWidthSchema = z.enum(['fit', 'fill']);
const compositeMaxWidthSchema = z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)]);
const compositeWeightSchema = z.preprocess(
  (value) => (typeof value === 'string' && /^[45678]00$/u.test(value) ? Number(value) : value),
  z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)]),
);

const compositeLayoutShape = {
  gap: frameSpacingSchema.optional(),
  align: compositeAlignSchema.optional(),
  justify: compositeJustifySchema.optional(),
  padding: frameSpacingSchema.optional(),
  paddingX: frameSpacingSchema.optional(),
  paddingY: frameSpacingSchema.optional(),
  grow: z.number().min(1).max(10).optional(),
  share: z.number().min(0.05).max(10).optional(),
  width: compositeWidthSchema.optional(),
  maxWidth: compositeMaxWidthSchema.optional(),
  children: z.array(z.lazy(() => compositeNodeSchema)).min(1).max(12),
};

const compositeLayoutBase = {
  type: z.literal('stack'),
  ...compositeLayoutShape,
};

export const compositeNodeSchema: z.ZodType<CompositeNode> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object(compositeLayoutBase),
    z.object({ ...compositeLayoutBase, type: z.literal('row') }),
    z.object({
      ...compositeLayoutBase,
      type: z.literal('grid'),
      columns: z.number().int().min(1).max(4).optional(),
      rows: z.number().int().min(1).max(4).optional(),
    }),
    z.object({
      ...compositeLayoutBase,
      type: z.literal('overlay'),
      place: z.enum(['top', 'center', 'bottom']).optional(),
    }),
    z.object({
      ...compositeLayoutBase,
      type: z.literal('card'),
      layout: z.enum(['stack', 'row']).optional(),
      fill: z.union([compositeColorSchema, z.literal('none')]).optional(),
      border: z.boolean().optional(),
      radius: z.number().min(0).max(64).optional(),
    }),
    z.object({
      type: z.literal('text'),
      value: z.string().min(1).max(60),
      token: z.enum(COMPOSITE_TOKENS),
      weight: compositeWeightSchema.optional(),
      color: compositeColorSchema.optional(),
      align: z.enum(['left', 'center', 'right', 'start', 'end']).optional(),
      maxLines: z.number().int().min(1).max(8).optional(),
      wrap: z.boolean().optional(),
    }),
    z.object({
      type: z.literal('badge'),
      value: z.string().min(1).max(40),
      tone: z.enum(['accent', 'surface']).optional(),
    }),
    z
      .object({
        type: z.literal('icon'),
        name: z.string().min(1).max(40).optional(),
        emoji: z.string().min(1).max(8).optional(),
        size: z.union([z.number().min(16).max(480), z.enum(['compact', 'regular', 'large', 'xlarge'])]),
      })
      .refine((node) => node.name !== undefined || node.emoji !== undefined, {
        message: 'icon needs a name or an emoji',
      }),
    z.object({
      type: z.literal('line'),
      color: compositeColorSchema.optional(),
      thickness: z.number().min(1).max(8).optional(),
      axis: z.enum(['x', 'y']).optional(),
    }),
    z.object({ type: z.literal('spacer') }),
  ]),
);

export const frameCompositeItemSchema = z.object({
  id: slugSchema,
  type: z.literal('composite'),
  intent: z.string().min(1).max(240),
  blueprint: compositeNodeSchema,
  ...itemLayout,
});

/**
 * A visual helper: the model names the UI artifact it imitates and composes
 * its blueprint from the same bricks as a composite. There is no closed
 * subtype vocabulary and no engine-owned anatomy.
 */
export const frameUiItemSchema = z.object({
  id: slugSchema,
  type: z.literal('ui'),
  /** Open semantic label of the imitated artifact, e.g. "чек доставки". */
  artifact: z.string().trim().min(1).max(80),
  intent: z.string().min(1).max(240),
  blueprint: compositeNodeSchema,
  ...itemLayout,
});

export const FRAME_TEXT_ROLES = ['quote', 'note', 'accent', 'voiceover-tail'] as const;
export type FrameTextRole = (typeof FRAME_TEXT_ROLES)[number];

export const frameTextItemSchema = z.object({
  id: slugSchema,
  type: z.literal('text'),
  role: z.enum(FRAME_TEXT_ROLES),
  lines: z.array(thesisLineSchema).min(1).max(3),
  token: z.enum(['display', 'headline', 'card', 'body', 'caption']).optional(),
  align: z.enum(['left', 'center']).optional(),
  color: z.enum(['ink', 'muted', 'accent', 'accentInk']).optional(),
  weight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)]).optional(),
  share: shareSchema.optional(),
  justify: justifySchema.optional(),
  padding: frameSpacingSchema.optional(),
  paddingX: frameSpacingSchema.optional(),
  paddingY: frameSpacingSchema.optional(),
});

export const frameItemSchema = z.discriminatedUnion('type', [
  frameThesisItemSchema,
  frameTextItemSchema,
  frameBlockItemSchema,
  frameRelationItemSchema,
  frameDecorItemSchema,
  frameCompositeItemSchema,
  frameUiItemSchema,
]);

/** A free shelf inside the body band: items flow vertically or side by side. */
export const frameShelfSchema = z.object({
  id: slugSchema,
  share: shareSchema,
  /** `stack` — items vertically, `row` — items side by side with their own shares. */
  flow: z.enum(['stack', 'row']).default('stack'),
  items: z.array(frameItemSchema).max(3).default([]),
  gap: frameSpacingSchema.optional(),
  align: alignSchema.optional(),
  justify: justifySchema.optional(),
  padding: frameSpacingSchema.optional(),
  paddingX: frameSpacingSchema.optional(),
  paddingY: frameSpacingSchema.optional(),
});

/** Header/footer band: the frame keeps the 3/10/3 vertical weights around them. */
export const frameBandSchema = z.object({
  flow: z.enum(['stack', 'row']).default('stack'),
  items: z.array(frameItemSchema).max(3).default([]),
  gap: frameSpacingSchema.optional(),
  align: alignSchema.optional(),
  justify: justifySchema.optional(),
  padding: frameSpacingSchema.optional(),
  paddingX: frameSpacingSchema.optional(),
  paddingY: frameSpacingSchema.optional(),
});

/**
 * Free frame composition inside the fixed 3/10/3 frame skeleton:
 * - header (weight 3) holds the thesis and optional decor;
 * - body (weight 10) is the free area: 1–4 shelves with arbitrary order/shares;
 * - footer (weight 3) holds an anchor, summary, caption or decor and is never
 *   inside the top-only zone.
 */
export const framePlanSchema = z
  .object({
    id: slugSchema.max(64),
    /** explainer — свободный объясняющий кадр; visual-helper — имитация UI; relation-template — трафарет-отношение. */
    category: z.enum(FRAME_CATEGORIES).default('explainer'),
    themeId: z.enum(BEAT_THEME_IDS),
    thesis: thesisPlanSchema,
    header: frameBandSchema,
    body: z.object({
      shelves: z.array(frameShelfSchema).min(1).max(4),
    }),
    footer: frameBandSchema,
  })
  .superRefine((plan, context) => {
    const ids = new Set<string>();
    const headerItems = plan.header.items;
    const bodyItems = plan.body.shelves.flatMap((shelf) => shelf.items);
    const footerItems = plan.footer.items;
    const allItems = [...headerItems, ...bodyItems, ...footerItems];
    for (const item of allItems) {
      if (ids.has(item.id)) {
        context.addIssue({
          code: 'custom',
          path: ['header'],
          message: `item id "${item.id}" is repeated`,
        });
      }
      ids.add(item.id);
    }
    const theses = allItems.filter((item) => item.type === 'thesis');
    if (theses.length !== 1) {
      context.addIssue({
        code: 'custom',
        path: ['header'],
        message: `a frame plan needs exactly one thesis item, got ${String(theses.length)}`,
      });
    }
    if (!headerItems.some((item) => item.type === 'thesis')) {
      context.addIssue({
        code: 'custom',
        path: ['header'],
        message: 'the thesis item belongs to the header band',
      });
    }
    if ([...bodyItems, ...footerItems].some((item) => item.type === 'thesis')) {
      context.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'thesis is only allowed in the header band',
      });
    }
    if (headerItems.some((item) => item.type !== 'thesis' && item.type !== 'decor')) {
      context.addIssue({
        code: 'custom',
        path: ['header'],
        message: 'the header band takes only thesis and decor items',
      });
    }
    if (!bodyItems.some((item) => item.type === 'block' || item.type === 'relation' || item.type === 'composite' || item.type === 'text' || item.type === 'ui')) {
      context.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'the body band needs at least one content item (block, relation, composite, text or ui)',
      });
    }
    const uiItems = allItems.filter((item) => item.type === 'ui');
    if (uiItems.length > 1) {
      context.addIssue({
        code: 'custom',
        path: ['body'],
        message: `a frame plan allows one ui item, got ${String(uiItems.length)}`,
      });
    }
    if (footerItems.some((item) => item.type === 'ui')) {
      context.addIssue({
        code: 'custom',
        path: ['footer'],
        message: 'a ui item belongs to the body band',
      });
    }
  });

export type FrameThesisItem = z.infer<typeof frameThesisItemSchema>;
export type FrameTextItem = z.infer<typeof frameTextItemSchema>;
export type FrameBlockItem = z.infer<typeof frameBlockItemSchema>;
export type FrameRelationItem = z.infer<typeof frameRelationItemSchema>;
export type FrameDecorItem = z.infer<typeof frameDecorItemSchema>;
export type FrameCompositeItem = z.infer<typeof frameCompositeItemSchema>;
export type FrameUiItem = z.infer<typeof frameUiItemSchema>;
export type FrameItem = z.infer<typeof frameItemSchema>;
export type FrameShelf = z.infer<typeof frameShelfSchema>;
export type FrameBand = z.infer<typeof frameBandSchema>;
export type FramePlan = z.infer<typeof framePlanSchema>;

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
  kind: z.enum(['fact', 'repeat', 'logic', 'length', 'text', 'ui']),
  message: z.string().min(1).max(240),
  /** For `repeat`, the other beat involved; lets the pipeline ignore hook-vs-hook repeats. */
  otherBeatId: z.string().min(1).max(64).optional(),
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
