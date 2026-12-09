import { z } from 'zod';
import type { FrameAnchor } from '../tree/anchor.js';
import type { FrameAlign, FrameScale } from '../tree/placement.js';
import type { TreeNode } from '../tree/schema.js';
import type { UnitScale, UnitStyle } from './units.js';

/**
 * The story boundary: the model writes a story name, a variant and slots; the
 * compiler owns the tree, the unit scale, the count and the placement.
 */

export const STORY_NAMES = ['hero', 'settings', 'table', 'gallery'] as const;
export type StoryName = (typeof STORY_NAMES)[number];

export const STORY_VARIANTS: Record<StoryName, readonly string[]> = {
  hero: ['number'],
  settings: ['list'],
  table: ['sections'],
  gallery: ['grid'],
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
  /** The frame thesis; the form title stays inside the body. */
  frameTitle: z.string().min(1).max(60).optional(),
  title: z.string().min(1).max(40),
  rows: z
    .array(
      z.object({
        emoji: z.string().min(1).max(8),
        label: z.string().min(1).max(40),
        value: z.string().min(1).max(24),
        toggle: z.boolean().optional(),
      }),
    )
    .min(3)
    .max(8),
  footer: z.string().min(1).max(60).optional(),
});

export type SettingsSlots = z.infer<typeof settingsSlotsSchema>;

const tableHeadersSchema = z.tuple([
  z.string().min(1).max(24),
  z.string().min(1).max(24),
  z.string().min(1).max(24),
]);

const tableRowSchema = z.tuple([
  z.string().min(1).max(40),
  z.string().min(1).max(24),
  z.string().min(1).max(24),
]);

export const tableSlotsSchema = z.object({
  frameTitle: z.string().min(1).max(60).optional(),
  title: z.string().min(1).max(40),
  headers: tableHeadersSchema,
  sections: z
    .array(
      z.object({
        title: z.string().min(1).max(40),
        rows: z.array(tableRowSchema).min(1).max(6),
      }),
    )
    .min(1)
    .max(4),
  footer: z.string().min(1).max(60).optional(),
});

export type TableSlots = z.infer<typeof tableSlotsSchema>;

export const gallerySlotsSchema = z.object({
  frameTitle: z.string().min(1).max(60).optional(),
  title: z.string().min(1).max(40),
  tiles: z
    .array(
      z.object({
        emoji: z.string().min(1).max(8),
        label: z.string().min(1).max(40),
      }),
    )
    .min(4)
    .max(6)
    .refine((tiles) => tiles.length % 2 === 0, {
      message: 'a gallery needs an even number of tiles (4 or 6)',
    }),
  footer: z.string().min(1).max(60).optional(),
});

export type GallerySlots = z.infer<typeof gallerySlotsSchema>;

export interface StoryDefinition {
  readonly story: StoryName;
  readonly variants: readonly string[];
  readonly slots: z.ZodType<unknown>;
  readonly unitScale: UnitScale;
  /** Optional correlation: pick the unit from the content count and zone. */
  readonly chooseUnit?: (slots: unknown) => UnitScale;
  readonly placement: StoryPlacement;
  readonly fit: StoryFit;
  readonly count: (slots: unknown) => number;
  readonly build: (slots: unknown, unit: UnitStyle) => TreeNode;
}
