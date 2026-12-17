import type { UiAssetKey } from '../../assets.js';
import type {
  TreeAlign,
  TreeBadge,
  TreeBar,
  TreeCard,
  TreeColor,
  TreeFill,
  TreeGrid,
  TreeAxis,
  TreeIcon,
  TreeJustify,
  TreeLine,
  TreePlot,
  TreePlotPoint,
  TreePortal,
  TreeRow,
  TreeSelection,
  TreeSpacer,
  TreeStack,
  TreeText,
  TreeToken,
  TreeWidth,
  TreeNode,
} from '../tree/schema.js';

/**
 * Node constructors: the vocabulary a recipe composes from.
 *
 * A recipe never writes a node literal inline. It picks a block (`card`, `row`,
 * `title`, `badge`) and passes content plus spacing steps; the block owns the
 * node's shape, `style.ts` owns its look.
 */

export interface TextProps {
  readonly color?: TreeColor;
  readonly align?: TreeText['align'];
  readonly maxLines?: number;
  readonly role?: 'title';
  readonly reveal?: number;
  readonly wrap?: boolean;
  readonly weight?: TreeText['weight'];
}

/** A text leaf; the token owns the size and the copy limit. */
export function text(value: string, token: TreeToken, props: TextProps = {}): TreeText {
  return { type: 'text', value, token, ...props };
}

/** The frame title: one per frame, the largest type in the composition. */
export function frameTitle(value: string, align: 'left' | 'center'): TreeText {
  return text(value, 'poster', { color: 'ink', align, maxLines: 2, role: 'title' });
}

/** The frame title: marked by meaning, so a contract does not guess from a token. */
export function title(value: string, align: 'left' | 'center'): TreeText {
  return text(value, 'headline', { color: 'ink', align, maxLines: 2, role: 'title' });
}

export function badge(value: string, tone?: 'accent' | 'surface'): TreeBadge {
  return tone === undefined ? { type: 'badge', value } : { type: 'badge', value, tone };
}

export function icon(name: UiAssetKey, size: TreeIcon['size']): TreeIcon {
  return { type: 'icon', name, size };
}

/** A large emoji as a subject; no asset key, no network. */
export function emojiIcon(emoji: string, size: TreeIcon['size']): TreeIcon {
  return { type: 'icon', emoji, size };
}

/**
 * Hero size for a 3D asset or emoji that carries the frame on its own.
 *
 * The icon ladder (`compact..xlarge`, 24–64) is a density step inside a card or
 * row; a hero subject is a different axis, so it is a pixel constant and not a
 * fifth ladder level. Use it only where one asset is the message.
 */
export const HERO_ICON_SIZE = 320;

export function line(
  props: {
    readonly color?: TreeColor;
    readonly thickness?: number;
    readonly axis?: 'x' | 'y';
  } = {},
): TreeLine {
  return { type: 'line', ...props };
}

export function bar(props: {
  readonly ratio: number;
  readonly referenceRatio?: number;
  readonly color?: TreeColor;
  readonly thickness?: number;
  readonly reveal?: number;
}): TreeBar {
  return { type: 'bar', ...props };
}

export function plot(props: {
  readonly x: TreeAxis;
  readonly y: TreeAxis;
  readonly points: readonly TreePlotPoint[];
  readonly quadrants?: { readonly x: number; readonly y: number };
}): TreePlot {
  return { type: 'plot', ...props };
}

export interface SpacingProps {
  readonly padding?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
  readonly gap?: number;
  readonly align?: TreeAlign;
  readonly justify?: TreeJustify;
  readonly grow?: number;
  readonly share?: number;
  readonly shrink?: number;
  readonly width?: TreeWidth;
  readonly maxWidth?: number;
  readonly band?: 'header' | 'body' | 'footer';
  readonly reveal?: number;
}

export function stack(children: readonly TreeNode[], props: SpacingProps = {}): TreeStack {
  return { type: 'stack', children, ...props };
}

export function row(children: readonly TreeNode[], props: SpacingProps = {}): TreeRow {
  return { type: 'row', children, ...props };
}

export function grid(
  children: readonly TreeNode[],
  props: SpacingProps & { readonly columns?: number; readonly rows?: number } = {},
): TreeGrid {
  return { type: 'grid', children, ...props };
}

/** An empty grid cell; it holds a place, not content. */
export function spacer(): TreeSpacer {
  return { type: 'spacer' };
}

/** A selected phrase with accent edges and range handles. */
export function selection(value: string, token: TreeSelection['token'] = 'headline'): TreeSelection {
  return { type: 'selection', value, token };
}

export interface CardProps extends SpacingProps {
  readonly layout?: 'stack' | 'row';
  readonly fill?: TreeFill;
  readonly radius?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
  readonly border?: boolean;
  readonly role?: 'bubble' | 'step' | 'side' | 'value' | 'root' | 'part' | 'object' | 'criterion' | 'cell';
  readonly side?: 'start' | 'end';
  readonly order?: number;
  readonly emphasis?: boolean;
  readonly marker?: 'start' | 'end';
}

/** The only element that hosts children: a plate with an inner layout. */
export function card(children: readonly TreeNode[], props: CardProps = {}): TreeCard {
  return { type: 'card', children, ...props };
}

export interface PortalProps {
  readonly label?: string;
  readonly shrink?: number;
  readonly padding?: number;
  readonly gap?: number;
  readonly grow?: number;
  readonly width?: TreeWidth;
  readonly maxWidth?: number;
}

/** A frame region that presents its content as an object, not as a reading. */
export function portal(children: readonly TreeNode[], props: PortalProps = {}): TreePortal {
  return { type: 'portal', children, ...props };
}
