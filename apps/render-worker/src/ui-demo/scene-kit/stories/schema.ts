import { z } from 'zod';
import type { FrameAnchor } from '../tree/anchor.js';
import type { FrameAlign, FrameScale } from '../tree/placement.js';
import type { TreeNode } from '../tree/schema.js';
import {
  identitySchema,
  optionSchema,
  rowSchema,
  statSchema,
  tableHeadersSchema,
  tableSectionSchema,
  tierSchema,
  tileSchema,
} from './content.js';
import { UNIT_SCALES, type UnitScale, type UnitStyle } from '../tree/units.js';
import { RELATION_IDS } from '../relations/registry.js';

/**
 * The story boundary: the model writes a story name, a variant and slots; the
 * compiler owns the tree, the unit scale, the count and the placement.
 */

export const STORY_NAMES = [
  'hero',
  'settings',
  'table',
  'gallery',
  'profile',
  'pricing',
  'poll',
] as const;
export type StoryName = (typeof STORY_NAMES)[number];

export const STORY_VARIANTS: Record<StoryName, readonly string[]> = {
  hero: ['number'],
  settings: ['list'],
  table: ['sections'],
  gallery: ['grid'],
  profile: ['facets'],
  pricing: ['tiers'],
  poll: ['bars'],
};

export type StoryFit = 'scale-first' | 'count-first' | 'center';

export interface StoryPlacement {
  readonly width: FrameScale;
  readonly anchor: FrameAnchor;
  readonly align: FrameAlign;
  readonly zoom?: number;
}

export const storyRequestSchema = z.object({
  story: z.enum(STORY_NAMES),
  variant: z.string().min(1).max(24),
  slots: z.unknown(),
});

export type StoryRequest = z.infer<typeof storyRequestSchema>;

export const heroSlotsSchema = z.object({
  eyebrow: z.string().min(1).max(40).optional(),
  value: z.string().min(1).max(28),
  note: z.string().min(1).max(60).optional(),
  details: z.array(z.string().min(1).max(40)).min(2).max(3).optional(),
});

export type HeroSlots = z.infer<typeof heroSlotsSchema>;

export const settingsSlotsSchema = z.object({
  /** The form title stays inside the body; the frame thesis is separate. */
  title: z.string().min(1).max(40),
  rows: z.array(rowSchema).min(3).max(8),
});

export type SettingsSlots = z.infer<typeof settingsSlotsSchema>;

export const tableSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  headers: tableHeadersSchema,
  sections: z.array(tableSectionSchema).min(1).max(4),
});

export type TableSlots = z.infer<typeof tableSlotsSchema>;

export const gallerySlotsSchema = z.object({
  title: z.string().min(1).max(40),
  tiles: z
    .array(tileSchema)
    .min(4)
    .max(6)
    .refine((tiles) => tiles.length % 2 === 0, {
      message: 'a gallery needs an even number of tiles (4 or 6)',
    }),
});

export type GallerySlots = z.infer<typeof gallerySlotsSchema>;

/** One object and its facets: who it is, three numbers, a short list. */
export const profileSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  identity: identitySchema,
  stats: z.array(statSchema).min(2).max(3),
  rows: z.array(rowSchema).min(3).max(6),
});

export type ProfileSlots = z.infer<typeof profileSlotsSchema>;

/** Two to four plans; one may be the accent. */
export const pricingSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  tiers: z.array(tierSchema).min(2).max(4),
});

export type PricingSlots = z.infer<typeof pricingSlotsSchema>;

/** A poll: a question and two to four answers with shares. */
export const pollSlotsSchema = z.object({
  title: z.string().min(1).max(40),
  question: z.string().min(1).max(80).optional(),
  options: z.array(optionSchema).min(2).max(4),
});

export type PollSlots = z.infer<typeof pollSlotsSchema>;

/** One frame holds at most four forms: more is a list, not a frame. */
export const FRAME_MAX_FORMS = 4;

/** One block of a form the author composes directly. */
export const blockSpecSchema = z.object({
  block: z.string().min(1).max(24),
  params: z.record(z.string(), z.unknown()).optional(),
});

export type BlockSpec = z.infer<typeof blockSpecSchema>;

/**
 * Author mode: the author names blocks from the vocabulary instead of choosing a
 * ready recipe. Blocks own their internals; the request only selects.
 */
export const blockFormRequestSchema = z.object({
  blocks: z.array(blockSpecSchema).min(1).max(4),
  slots: z.unknown(),
});

export type BlockFormRequest = z.infer<typeof blockFormRequestSchema>;

/**
 * A relation as a frame form: the meaning comes from the relation module, the
 * frame owns bands, zones and the unit scale. `support` is the one text line a
 * wide composition gets instead of being stretched to the band.
 */
export const relationFormRequestSchema = z.object({
  relation: z.enum(RELATION_IDS),
  variant: z.string().min(1).max(24),
  slots: z.unknown(),
  unit: z.enum(UNIT_SCALES).optional(),
  orientation: z.enum(['horizontal', 'vertical']).optional(),
  support: z.string().min(1).max(120).optional(),
});

export type RelationFormRequestSchema = z.infer<typeof relationFormRequestSchema>;

export const formRequestSchema = z.union([
  storyRequestSchema,
  blockFormRequestSchema,
  relationFormRequestSchema,
]);

export type FormRequest = z.infer<typeof formRequestSchema>;

/**
 * The frame boundary: the generator writes the thesis, the footer and 1–4
 * forms; the engine owns the body layout, the unit scale and the placement.
 */
export const frameRequestSchema = z.object({
  frameTitle: z.string().min(1).max(60).optional(),
  footer: z.string().min(1).max(60).optional(),
  forms: z.array(formRequestSchema).min(1).max(FRAME_MAX_FORMS),
});

export type FrameRequest = z.infer<typeof frameRequestSchema>;

export interface StoryDefinition {
  readonly story: StoryName;
  readonly variants: readonly string[];
  readonly slots: z.ZodType<unknown>;
  /** Constraints JSON Schema cannot express (e.g. an even tile count). */
  readonly rules?: readonly string[];
  /** The form's natural axis: a wide form cannot be halved. */
  readonly axis: 'vertical' | 'horizontal';
  /** `hero` owns the whole scene: no frame bands, never combined. */
  readonly fullBleed?: boolean;
  readonly unitScale: UnitScale;
  /** Optional correlation: pick the unit from the content count and zone. */
  readonly chooseUnit?: (slots: unknown) => UnitScale;
  /** What `count` counts, for capacity messages. */
  readonly countUnit: 'rows' | 'sections' | 'tiles' | 'values' | 'tiers' | 'options';
  readonly placement: StoryPlacement;
  readonly fit: StoryFit;
  readonly count: (slots: unknown) => number;
  readonly build: (slots: unknown, unit: UnitStyle) => TreeNode;
}
