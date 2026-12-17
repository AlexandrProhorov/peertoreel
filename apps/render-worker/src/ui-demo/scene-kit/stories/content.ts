import { z } from 'zod';

/**
 * Shared content nouns of the form layer.
 *
 * A block renders one noun (rows, tiles, stats, tiers, options); a recipe
 * picks blocks and their order. Keeping the nouns here means a new form is a
 * record, not another `build()` function, and every block parses the same
 * shape the recipe admits.
 */

export const rowSchema = z.object({
  emoji: z.string().min(1).max(8),
  label: z.string().min(1).max(40),
  value: z.string().min(1).max(24),
  toggle: z.boolean().optional(),
});

export type Row = z.infer<typeof rowSchema>;

export const tileSchema = z.object({
  emoji: z.string().min(1).max(8),
  label: z.string().min(1).max(40),
});

export type Tile = z.infer<typeof tileSchema>;

export const tableHeadersSchema = z.tuple([
  z.string().min(1).max(24),
  z.string().min(1).max(24),
  z.string().min(1).max(24),
]);

export const tableRowSchema = z.tuple([
  z.string().min(1).max(40),
  z.string().min(1).max(24),
  z.string().min(1).max(24),
]);

export const tableSectionSchema = z.object({
  title: z.string().min(1).max(40),
  rows: z.array(tableRowSchema).min(1).max(6),
});

export type TableSection = z.infer<typeof tableSectionSchema>;

export const identitySchema = z.object({
  emoji: z.string().min(1).max(8),
  name: z.string().min(1).max(24),
  caption: z.string().min(1).max(40).optional(),
  badge: z.string().min(1).max(12).optional(),
});

export type Identity = z.infer<typeof identitySchema>;

export const statSchema = z.object({
  value: z.string().min(1).max(12),
  label: z.string().min(1).max(24),
});

export type Stat = z.infer<typeof statSchema>;

export const tierSchema = z.object({
  name: z.string().min(1).max(20),
  price: z.string().min(1).max(12),
  features: z.array(z.string().min(1).max(24)).min(1).max(3),
  accent: z.boolean().optional(),
});

export type Tier = z.infer<typeof tierSchema>;

export const optionSchema = z.object({
  label: z.string().min(1).max(40),
  percent: z.number().int().min(0).max(100),
  accent: z.boolean().optional(),
});

export type Option = z.infer<typeof optionSchema>;

/** One action card: a leading avatar, an optional short label, a trailing action. */
export const actionCardSchema = z.object({
  emoji: z.string().min(1).max(8),
  label: z.string().min(1).max(16).optional(),
  action: z.enum(['plus', 'chevron', 'check']).optional(),
});

export type ActionCard = z.infer<typeof actionCardSchema>;
