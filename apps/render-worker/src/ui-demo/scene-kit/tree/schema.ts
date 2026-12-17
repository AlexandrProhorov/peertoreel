import { z } from 'zod';
import { FRAME_SPACING } from '@peertoreel/contracts';
import { ASSET_KEYS, type UiAssetKey } from '../../assets.js';

/**
 * The layout tree, split by responsibility.
 *
 * - layout nodes (`stack`, `row`, `grid`, `overlay`) own geometry: flow, spacing,
 *   sizing and the only allowed layering;
 * - element nodes (`card`, `text`, `badge`, `icon`, `line`) own content and meaning;
 * - `style.ts` owns the look (colours, radii, paddings, type): no element render
 *   decides a radius or a colour on its own.
 *
 * There are no coordinates here at all. A stack/row lays children out in flow,
 * so two siblings cannot overlap; only an explicit overlay may stack layers.
 * Padding and gap come from a fixed scale, so rhythm cannot drift by a pixel.
 */

export const SPACING = FRAME_SPACING;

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
  'signal',
  'alert',
] as const;

export const TREE_TOKENS = ['poster', 'display', 'headline', 'card', 'body', 'caption'] as const;

/**
 * Icon sizes are a scale, not free numbers: dense rows, cards, features and hero
 * art need four different weights, and a named step keeps them consistent.
 */
export const ICON_SCALE = ['compact', 'regular', 'large', 'xlarge'] as const;
export type IconScale = (typeof ICON_SCALE)[number];
export const ICON_SCALE_PX: Record<IconScale, number> = {
  compact: 26,
  regular: 34,
  large: 52,
  xlarge: 69,
};
export type IconSize = number | IconScale;

export function resolveIconSize(size: IconSize): number {
  return typeof size === 'number' ? Math.round(size * 1.08) : ICON_SCALE_PX[size];
}

/** The two kinds of node; a frame is a tree of both, never a third kind. */
export const LAYOUT_TYPES = ['stack', 'row', 'grid', 'overlay'] as const;
export const ELEMENT_TYPES = ['card', 'text', 'badge', 'icon', 'line', 'bar', 'plot', 'selection'] as const;

export type LayoutType = (typeof LAYOUT_TYPES)[number];
export type ElementType = (typeof ELEMENT_TYPES)[number];
export type TreeColor = (typeof TREE_COLORS)[number];
/** A plate may also be explicitly absent (`none`), which keeps the layout and drops the fill. */
export type TreeFill = TreeColor | 'none';
export type TreeToken = (typeof TREE_TOKENS)[number];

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

export type TreeAlign = z.infer<typeof align>;
export type TreeJustify = z.infer<typeof justify>;
export type TreeWidth = z.infer<typeof width>;

/** Sizing shared by every node: it belongs to the node, never to a frame. */
interface SizeProps {
  readonly width?: TreeWidth;
  readonly maxWidth?: number;
  readonly grow?: number;
  /** `0` keeps a natural size inside a smaller zone instead of squeezing it. */
  readonly shrink?: number;
  /** Stagger order inside a form; the renderer fades the node in. */
  readonly reveal?: number;
}

/**
 * A shelf takes an exact share of the free space on the main axis (basis 0),
 * so a beat plan can place vertical shelves by proportion instead of by content.
 */
export type TreeShare = number;

/** Spacing properties a layout node owns. */
interface LayoutProps extends SizeProps {
  readonly padding?: number;
  /** Per-axis padding; overrides `padding` on that axis. */
  readonly paddingX?: number;
  readonly paddingY?: number;
  readonly gap?: number;
  readonly align?: TreeAlign;
  readonly justify?: TreeJustify;
  /** Exact share of the main-axis space; basis 0, grows by this weight. */
  readonly share?: TreeShare;
  /** Frame band: lets the linter measure header/body/footer as regions. */
  readonly band?: 'header' | 'body' | 'footer';
  readonly children: readonly TreeNode[];
}

export interface TreeStack extends LayoutProps {
  readonly type: 'stack';
}

export interface TreeRow extends LayoutProps {
  readonly type: 'row';
}

export interface TreeGrid extends LayoutProps {
  readonly type: 'grid';
  /** Equal columns; the content is a list of peers, not a document. */
  readonly columns?: number;
  /** Equal rows; used by the frame zone grid so cells keep thirds. */
  readonly rows?: number;
}

export interface TreeOverlay extends LayoutProps {
  readonly type: 'overlay';
  /** Overlay only: where the layer sits. */
  readonly place?: 'top' | 'center' | 'bottom';
}

export type LayoutNode = TreeStack | TreeRow | TreeGrid | TreeOverlay;

export interface TreeText {
  readonly type: 'text';
  readonly value: string;
  readonly token: TreeToken;
  /** Optional weight override (same ladder as the type scale). */
  readonly weight?: 400 | 500 | 600 | 700 | 800;
  readonly color?: TreeColor;
  readonly align?: 'left' | 'center' | 'right' | 'start' | 'end';
  /** Accepted for tolerance, ignored by the renderer: width belongs to containers. */
  readonly width?: TreeWidth;
  readonly maxWidth?: number;
  /** A measurement gate rejects the frame when this text needs more lines. */
  readonly maxLines?: number;
  /** Frame semantics: the frame title, checked by the contract instead of a token. */
  readonly role?: 'title';
  /** Stagger order inside a form; the renderer fades the node in. */
  readonly reveal?: number;
  /** Copy never wraps by default: a label must fit or overflow visibly. */
  readonly wrap?: boolean;
  /** Legacy flag: `true` means "keep one line", which is already the default. */
  readonly nowrap?: boolean;
}

export interface TreeIcon {
  readonly type: 'icon';
  /** A local 3D emoji by name; `emoji` is a fallback for older answers. */
  readonly name?: UiAssetKey;
  readonly emoji?: string;
  readonly size: IconSize;
}

export interface TreeLine {
  readonly type: 'line';
  readonly color?: TreeColor;
  readonly thickness?: number;
  /** `x` — horizontal (default), `y` — vertical. A vertical line stretches in a row. */
  readonly axis?: 'x' | 'y';
}

/**
 * A proportional value on a shared scale. `ratio` is the position, 0..1;
 * `referenceRatio` optionally marks a baseline. No coordinates: the renderer
 * turns the ratio into a length inside the parent track.
 */
export interface TreeBar {
  readonly type: 'bar';
  /** Horizontal position on the shared scale, 0..1. */
  readonly ratio: number;
  readonly referenceRatio?: number;
  readonly color?: TreeColor;
  readonly thickness?: number;
  /** Stagger order; the fill grows from zero when the block appears. */
  readonly reveal?: number;
}

export interface TreeAxis {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly unit?: string;
}

export interface TreePlotPoint {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
}

/**
 * A two-axis trade-off map. Normalised coordinates live inside this element
 * only; tree cards still have no x/y.
 */
export interface TreePlot {
  readonly type: 'plot';
  readonly x: TreeAxis;
  readonly y: TreeAxis;
  readonly points: readonly TreePlotPoint[];
  /** Optional threshold lines, as 0..1 positions; 0.5/0.5 is the midpoint. */
  readonly quadrants?: { readonly x: number; readonly y: number };
}

/** A compact marked label. Formerly `pill`; the name says what it means. */
export interface TreeBadge {
  readonly type: 'badge';
  readonly value: string;
  readonly tone?: 'accent' | 'surface';
}

/** An empty cell in a zone grid: it holds a place, not content. */
export interface TreeSpacer {
  readonly type: 'spacer';
}

/**
 * A selected phrase: a text range with accent brackets and two range handles.
 * It is a decorative emphasis primitive, not an input control.
 */
export interface TreeSelection {
  readonly type: 'selection';
  readonly value: string;
  readonly token?: 'headline' | 'card' | 'body' | 'caption';
}

/**
 * A portal is a frame region that hosts one content block and presents it as an
 * object: a border, an optional label, and an optional shrink that behaves like
 * a screenshot. It is a container, not a reading: its content may be a form, a
 * relation snippet, text or an image.
 */
export interface TreePortal extends SizeProps {
  readonly type: 'portal';
  /** Placeholder chrome label; a real device frame is a later preset. */
  readonly label?: string;
  /** 0.5–1: scales the content like CSS `zoom`, layout included. */
  readonly shrink?: number;
  readonly padding?: number;
  readonly gap?: number;
  readonly children: readonly TreeNode[];
}

/**
 * A card is an element that hosts an inner layout. Its look (background,
 * radius, padding) comes from `style.ts`; it only names a theme role.
 */
export interface TreeCard extends SizeProps {
  readonly type: 'card';
  /** Inner layout direction; the card itself is not a layout node. */
  readonly layout?: 'stack' | 'row';
  readonly padding?: number;
  /** Per-axis padding; overrides `padding` on that axis. */
  readonly paddingX?: number;
  readonly paddingY?: number;
  /** A hairline plate border from the theme: makes a panel, not a blob. */
  readonly border?: boolean;
  readonly gap?: number;
  readonly align?: TreeAlign;
  readonly justify?: TreeJustify;
  /** Theme role for the plate; `surface` by default, `none` drops the plate. */
  readonly fill?: TreeFill;
  readonly radius?: number;
  /** Frame semantics: a chat bubble, a step, a compared side, a value, a part. */
  readonly role?: 'bubble' | 'step' | 'side' | 'value' | 'root' | 'part' | 'object' | 'criterion' | 'cell';
  /** Bubble side inside the frame; the bubble row derives its alignment from it. */
  readonly side?: 'start' | 'end';
  /** Position in an ordered relation; a set declares none. */
  readonly order?: number;
  /**
   * Semantic emphasis: a contract may allow at most one emphasised unit.
   * How it looks (fill, weight, mark) is the preset's decision, not the tree's.
   */
  readonly emphasis?: boolean;
  /** Presentation marker on the card edge; adds no layout level. */
  readonly marker?: 'start' | 'end';
  readonly children: readonly TreeNode[];
}

export type ElementNode =
  | TreeCard
  | TreePortal
  | TreeSpacer
  | TreeSelection
  | TreeText
  | TreeBadge
  | TreeIcon
  | TreeLine
  | TreeBar
  | TreePlot;
export type TreeNode = LayoutNode | ElementNode;

export function isLayoutNode(node: TreeNode): node is LayoutNode {
  return (
    node.type === 'stack' || node.type === 'row' || node.type === 'grid' || node.type === 'overlay'
  );
}

export function isLeafNode(
  node: TreeNode,
): node is TreeText | TreeIcon | TreeLine | TreeBadge | TreeBar | TreePlot | TreeSpacer | TreeSelection {
  return (
    node.type === 'text' ||
    node.type === 'icon' ||
    node.type === 'line' ||
    node.type === 'badge' ||
    node.type === 'bar' ||
    node.type === 'plot' ||
    node.type === 'spacer' ||
    node.type === 'selection'
  );
}

/** A token owns how much copy fits its role; a longer line is a content error. */
const TEXT_LIMITS: Record<TreeToken, number> = {
  poster: 28,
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
    weight: z
      .union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)])
      .optional(),
    color: color.optional(),
    align: z.enum(['left', 'center', 'right', 'start', 'end']).optional(),
    width: width.optional(),
    maxWidth: maxWidth.optional(),
    maxLines: z.number().int().min(1).max(8).optional(),
    role: z.literal('title').optional(),
    reveal: z.number().int().min(0).max(8).optional(),
    wrap: z.boolean().optional(),
    nowrap: z.boolean().optional(),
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
    size: z.union([z.number().min(16).max(480), z.enum(ICON_SCALE)]),
  })
  .refine((node) => node.name !== undefined || node.emoji !== undefined, {
    message: 'icon needs a name (3D emoji) or an emoji fallback',
  });

const lineSchema: z.ZodType<TreeLine> = z.object({
  type: z.literal('line'),
  color: color.optional(),
  thickness: z.number().min(1).max(8).optional(),
  axis: z.enum(['x', 'y']).optional(),
});

const barSchema: z.ZodType<TreeBar> = z.object({
  type: z.literal('bar'),
  ratio: z.number().min(0).max(1),
  referenceRatio: z.number().min(0).max(1).optional(),
  color: color.optional(),
  thickness: z.number().min(2).max(32).optional(),
  reveal: z.number().int().min(0).max(8).optional(),
});

const axisSchema = z.object({
  label: z.string().min(1).max(24),
  min: z.number().finite(),
  max: z.number().finite(),
  unit: z.string().min(1).max(12).optional(),
});

const plotSchema: z.ZodType<TreePlot> = z.object({
  type: z.literal('plot'),
  x: axisSchema,
  y: axisSchema,
  points: z
    .array(
      z.object({
        id: z.string().min(1).max(24),
        label: z.string().min(1).max(24),
        x: z.number().finite(),
        y: z.number().finite(),
      }),
    )
    .min(2)
    .max(6),
  quadrants: z
    .object({
      x: z.number().min(0).max(1),
      y: z.number().min(0).max(1),
    })
    .optional(),
});

const badgeShape = {
  value: z.string().min(1).max(40),
  tone: z.enum(['accent', 'surface']).optional(),
};

const badgeSchema: z.ZodType<TreeBadge> = z.object({
  type: z.literal('badge'),
  ...badgeShape,
});

const layoutShape = {
  padding: spacingSchema.optional(),
  paddingX: spacingSchema.optional(),
  paddingY: spacingSchema.optional(),
  gap: spacingSchema.optional(),
  align: align.optional(),
  justify: justify.optional(),
  band: z.enum(['header', 'body', 'footer']).optional(),
  grow: z.number().min(1).max(10).optional(),
  share: z.number().min(0.05).max(10).optional(),
  shrink: z.number().min(0).max(1).optional(),
  reveal: z.number().int().min(0).max(8).optional(),
  width: width.optional(),
  maxWidth: maxWidth.optional(),
  children: z.array(z.lazy(() => treeNodeSchema)).min(1).max(21),
};

const stackSchema: z.ZodType<TreeStack> = z.object({ type: z.literal('stack'), ...layoutShape });

const rowSchema: z.ZodType<TreeRow> = z.object({ type: z.literal('row'), ...layoutShape });

const gridSchema: z.ZodType<TreeGrid> = z.object({
  type: z.literal('grid'),
  ...layoutShape,
  columns: z.number().int().min(1).max(4).optional(),
  rows: z.number().int().min(1).max(4).optional(),
});

const overlaySchema: z.ZodType<TreeOverlay> = z.object({
  type: z.literal('overlay'),
  ...layoutShape,
  place: z.enum(['top', 'center', 'bottom']).optional(),
});

const cardSchema: z.ZodType<TreeCard> = z.object({
  type: z.literal('card'),
  layout: z.enum(['stack', 'row']).optional(),
  padding: spacingSchema.optional(),
  gap: spacingSchema.optional(),
  align: align.optional(),
  justify: justify.optional(),
  grow: z.number().min(1).max(10).optional(),
  shrink: z.number().min(0).max(1).optional(),
  reveal: z.number().int().min(0).max(8).optional(),
  width: width.optional(),
  maxWidth: maxWidth.optional(),
  fill: z.union([color, z.literal('none')]).optional(),
  radius: z.number().min(0).max(64).optional(),
  role: z
    .enum(['bubble', 'step', 'side', 'value', 'root', 'part', 'object', 'criterion', 'cell'])
    .optional(),
  side: z.enum(['start', 'end']).optional(),
  order: z.number().int().min(0).max(20).optional(),
  emphasis: z.boolean().optional(),
  marker: z.enum(['start', 'end']).optional(),
  /* A table cell needs a tall row without a wide one: padding per axis. */
  paddingX: spacingSchema.optional(),
  paddingY: spacingSchema.optional(),
  border: z.boolean().optional(),
  children: z.array(z.lazy(() => treeNodeSchema)).min(1).max(21),
});

const spacerSchema: z.ZodType<TreeSpacer> = z.object({ type: z.literal('spacer') });

const selectionSchema: z.ZodType<TreeSelection> = z.object({
  type: z.literal('selection'),
  value: z.string().min(1).max(40),
  token: z.enum(['headline', 'card', 'body', 'caption']).optional(),
});

const portalSchema: z.ZodType<TreePortal> = z.object({
  type: z.literal('portal'),
  label: z.string().min(1).max(24).optional(),
  shrink: z.number().min(0.5).max(1).optional(),
  padding: spacingSchema.optional(),
  gap: spacingSchema.optional(),
  grow: z.number().min(1).max(10).optional(),
  width: width.optional(),
  maxWidth: maxWidth.optional(),
  children: z.array(z.lazy(() => treeNodeSchema)).min(1).max(3),
});

export const treeNodeSchema: z.ZodType<TreeNode> = z.lazy(() =>
  z.union([
    stackSchema,
    rowSchema,
    gridSchema,
    overlaySchema,
    cardSchema,
    portalSchema,
    spacerSchema,
    selectionSchema,
    textSchema,
    badgeSchema,
    iconSchema,
    lineSchema,
    barSchema,
    plotSchema,
  ]),
);

/** Optional axes a frame may vary on without losing its contract. */
export const treeVariationSchema = z.object({
  /**
   * Legacy film knob: a stand-in for content emphasis that picks the last reply
   * on that side. Content emphasis itself lives on the message, not here.
   */
  accentSide: z.enum(['left', 'right']).optional(),
  avatar: z.boolean().optional(),
  titleAlign: z.enum(['left', 'center']).optional(),
  /** Reading direction of a relation's units: layout only, never meaning. */
  orientation: z.enum(['horizontal', 'vertical']).optional(),
  /** The band has room: a surface may grow, its copy stays natural. */
  fill: z.boolean().optional(),
});

export type TreeVariation = z.infer<typeof treeVariationSchema>;

/**
 * A frame is a small tree: deeper nesting reads as a box inside a box inside a box.
 * A grouped sequence inside a connector rail reaches seven levels because layout
 * wrappers (root, rail row, body stack, distribution row) are counted together
 * with the two visual plates (group, reply). A multi-zone body adds one more
 * wrapper (the zone), so a two-column settings frame reaches nine.
 */
export const TREE_MAX_DEPTH = 9;

/** Structural rules the schema cannot express with a single node. */
export function treeIssues(node: TreeNode, depth = 1): string[] {
  const issues: string[] = [];

  if (depth > TREE_MAX_DEPTH) {
    issues.push(`tree depth ${String(depth)} exceeds ${String(TREE_MAX_DEPTH)} at "${node.type}"`);
  }

  if (!isLeafNode(node)) {
    for (const child of node.children) {
      issues.push(...treeIssues(child, depth + 1));
    }
  }

  return issues;
}
