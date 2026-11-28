import { z } from 'zod';
import { ASSET_KEYS, type UiAssetKey } from '../../assets.js';

/**
 * The layout tree: containers own spacing, leaves own content.
 *
 * There are no coordinates here at all. A stack/row lays children out in flow,
 * so two siblings cannot overlap; only an explicit overlay may stack layers.
 * Padding and gap come from a fixed scale, so rhythm cannot drift by a pixel.
 */

export const SPACING = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const;

export const spacingSchema = z
  .number()
  .int()
  .refine((value) => (SPACING as readonly number[]).includes(value), {
    message: `spacing must be one of ${SPACING.join('/')}`,
  });

export const TREE_COLORS = [
  'ink',
  'muted',
  'accent',
  'accentInk',
  'surface',
  'surfaceInk',
  'background',
] as const;

export const TREE_TOKENS = ['display', 'headline', 'card', 'body', 'caption'] as const;

const color = z.enum(TREE_COLORS);
const token = z.enum(TREE_TOKENS);
const align = z.enum(['start', 'center', 'end', 'stretch']);
const justify = z.enum(['start', 'center', 'end', 'between']);
/**
 * How much room a node takes along its container's main axis:
 * `fit` — by content, `fill` — all available. The cap is a share of the
 * parent, so the model picks a step, never a pixel.
 */
const width = z.enum(['fit', 'fill']);
const maxWidth = z.number().int().refine((value) => [25, 50, 75, 100].includes(value), {
  message: 'maxWidth must be one of 25/50/75/100',
});

export interface TreeText {
  readonly type: 'text';
  readonly value: string;
  readonly token: z.infer<typeof token>;
  readonly color?: z.infer<typeof color>;
  readonly align?: 'left' | 'center' | 'right' | 'start' | 'end';
  /** Accepted for tolerance, ignored by the renderer: width belongs to containers. */
  readonly width?: z.infer<typeof width>;
  readonly maxWidth?: number;
  /** A measurement gate rejects the frame when this text needs more lines. */
  readonly maxLines?: number;
}

export interface TreeIcon {
  readonly type: 'icon';
  /** A local 3D emoji by name; `emoji` is a fallback for older answers. */
  readonly name?: UiAssetKey;
  readonly emoji?: string;
  readonly size: number;
}

export interface TreeLine {
  readonly type: 'line';
  readonly color?: z.infer<typeof color>;
  readonly thickness?: number;
}

export interface TreePill {
  readonly type: 'pill';
  readonly value: string;
  readonly tone?: 'accent' | 'surface';
}

export interface TreeContainer {
  readonly type: 'stack' | 'row' | 'card' | 'overlay';
  readonly padding?: number;
  readonly gap?: number;
  readonly align?: z.infer<typeof align>;
  readonly justify?: z.infer<typeof justify>;
  readonly grow?: number;
  readonly fill?: z.infer<typeof color>;
  readonly radius?: number;
  readonly width?: z.infer<typeof width>;
  readonly maxWidth?: number;
  readonly children: readonly TreeNode[];
  /** Overlay only: where the layer sits. */
  readonly place?: 'top' | 'center' | 'bottom';
}

export type TreeNode = TreeContainer | TreeText | TreeIcon | TreeLine | TreePill;

/** A token owns how much copy fits its role; a longer line is a content error. */
const TEXT_LIMITS: Record<z.infer<typeof token>, number> = {
  display: 24,
  headline: 40,
  card: 56,
  body: 180,
  caption: 40,
};

const textSchema: z.ZodType<TreeText> = z
  .object({
    type: z.literal('text'),
    value: z.string().min(1).max(200),
    token,
    color: color.optional(),
    align: z.enum(['left', 'center', 'right', 'start', 'end']).optional(),
    width: width.optional(),
    maxWidth: maxWidth.optional(),
    maxLines: z.number().int().min(1).max(8).optional(),
  })
  .superRefine((node, context) => {
    const limit = TEXT_LIMITS[node.token];
    if (node.value.length > limit) {
      context.addIssue({
        code: 'custom',
        path: ['value'],
        message: `${node.token} copy is limited to ${String(limit)} characters, got ${String(node.value.length)}`,
      });
    }
  });

const iconSchema: z.ZodType<TreeIcon> = z
  .object({
    type: z.literal('icon'),
    name: z.enum(ASSET_KEYS).optional(),
    emoji: z.string().min(1).max(8).optional(),
    size: z.number().min(16).max(160),
  })
  .refine((node) => node.name !== undefined || node.emoji !== undefined, {
    message: 'icon needs a name (3D emoji) or an emoji fallback',
  });

const lineSchema: z.ZodType<TreeLine> = z.object({
  type: z.literal('line'),
  color: color.optional(),
  thickness: z.number().min(1).max(8).optional(),
});

const pillSchema: z.ZodType<TreePill> = z.object({
  type: z.literal('pill'),
  value: z.string().min(1).max(40),
  tone: z.enum(['accent', 'surface']).optional(),
});

const containerShape = {
  padding: spacingSchema.optional(),
  gap: spacingSchema.optional(),
  align: align.optional(),
  justify: justify.optional(),
  grow: z.number().min(1).max(10).optional(),
  fill: color.optional(),
  radius: z.number().min(0).max(64).optional(),
  width: width.optional(),
  maxWidth: maxWidth.optional(),
  children: z.array(z.lazy(() => treeNodeSchema)).min(1).max(21),
};

const stackSchema: z.ZodType<TreeContainer> = z.object({
  type: z.literal('stack'),
  ...containerShape,
});

const rowSchema: z.ZodType<TreeContainer> = z.object({
  type: z.literal('row'),
  ...containerShape,
});

const cardSchema: z.ZodType<TreeContainer> = z.object({
  type: z.literal('card'),
  ...containerShape,
});

const overlaySchema: z.ZodType<TreeContainer> = z.object({
  type: z.literal('overlay'),
  ...containerShape,
  place: z.enum(['top', 'center', 'bottom']).optional(),
});

export const treeNodeSchema: z.ZodType<TreeNode> = z.lazy(() =>
  z.union([stackSchema, rowSchema, cardSchema, overlaySchema, textSchema, iconSchema, lineSchema, pillSchema]),
);

/** Optional axes a frame may vary on without losing its contract. */
export const treeVariationSchema = z.object({
  accentSide: z.enum(['left', 'right']).optional(),
  avatar: z.boolean().optional(),
  titleAlign: z.enum(['left', 'center']).optional(),
});

export type TreeVariation = z.infer<typeof treeVariationSchema>;

/** A frame is a small tree: deeper nesting reads as a box inside a box inside a box. */
export const TREE_MAX_DEPTH = 5;

/** Structural rules the schema cannot express with a single node. */
export function treeIssues(node: TreeNode, depth = 1): string[] {
  const issues: string[] = [];

  if (depth > TREE_MAX_DEPTH) {
    issues.push(`tree depth ${String(depth)} exceeds ${String(TREE_MAX_DEPTH)} at "${node.type}"`);
  }

  if (node.type !== 'text' && node.type !== 'icon' && node.type !== 'line' && node.type !== 'pill') {
    for (const child of node.children) {
      issues.push(...treeIssues(child, depth + 1));
    }
  }

  return issues;
}
