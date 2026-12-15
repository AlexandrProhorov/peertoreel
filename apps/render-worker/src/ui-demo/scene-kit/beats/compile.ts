import { CANVAS } from '../platform.js';
import { badge, card, line, row, spacer, stack, text } from '../frames/blocks.js';
import type { TreeNode, TreeToken } from '../tree/schema.js';
import { TYPE_SCALE } from '../typography.js';
import type {
  FrameItem,
  FramePlan,
  ResolvedFrameItem,
  ResolvedFramePlan,
  ResolvedFrameShelf,
  ThesisLine,
  ThesisPlan,
} from './plan.js';

/**
 * The frame compiler: resolved free plan -> tree.
 *
 * It owns three decisions the frame vocabulary cannot make for itself:
 * - thesis size is fitted to the frame width instead of picked from a token;
 * - shelves take exact shares of the frame height (`share` on layout nodes);
 * - a thesis may be painted as an accent plate (the lime pill).
 * Nothing here knows a topic; content arrives as resolved plan nodes.
 */

/** The thesis should fill 80–90% of the canvas width; keep a real side margin. */
export const THESIS_FILL = 0.85;
export const THESIS_TOKENS: readonly TreeToken[] = ['poster', 'display', 'headline'];
export const THESIS_SEGMENT_GAP = 16;

/** Onest ExtraBold advance estimate, in em; calibrated against rendered stills. */
const NARROW = new Set([' ', '.', ',', ':', ';', '!', '?', '·', '-', '—', '/', '«', '»', '1', 'l', 'i', 'I', '|']);
const WIDE = new Set(['м', 'ш', 'щ', 'ж', 'ю', 'w', 'm', 'M', 'W', 'Ж', 'Ш', 'Щ']);

export function estimateTextWidth(value: string, fontSize: number): number {
  let em = 0;
  for (const char of value) {
    if (NARROW.has(char)) em += 0.30;
    else if (WIDE.has(char)) em += 0.66;
    else em += 0.54;
  }
  return em * fontSize;
}

function lineWidth(line: ThesisLine, fontSize: number): number {
  const segments = line.segments.reduce((sum, segment) => sum + estimateTextWidth(segment.text, fontSize), 0);
  return segments + Math.max(0, line.segments.length - 1) * THESIS_SEGMENT_GAP;
}

export interface ThesisFit {
  readonly token: TreeToken;
  readonly fontSize: number;
  readonly maxLineWidth: number;
}

export function fitThesis(lines: readonly ThesisLine[], maxWidth: number): ThesisFit {
  for (const token of THESIS_TOKENS) {
    const fontSize = TYPE_SCALE[token as keyof typeof TYPE_SCALE].fontSize;
    const widths = lines.map((line) => lineWidth(line, fontSize));
    const widest = Math.max(...widths);
    if (widest <= maxWidth) {
      return { token, fontSize, maxLineWidth: widest };
    }
  }
  const fallback = THESIS_TOKENS[THESIS_TOKENS.length - 1] ?? 'headline';
  const fontSize = TYPE_SCALE[fallback as keyof typeof TYPE_SCALE].fontSize;
  return {
    token: fallback,
    fontSize,
    maxLineWidth: Math.max(...lines.map((line) => lineWidth(line, fontSize))),
  };
}

export function buildThesis(thesis: ThesisPlan, token: TreeToken): TreeNode {
  const centered = thesis.align !== 'left';
  const wholePlate = thesis.plate === 'accent';
  const lines = thesis.lines.map((line, index) => {
    const onPlate = wholePlate || line.plate === 'accent';
    const label = row(
      line.segments.map((segment) =>
        text(segment.text, token, {
          color: onPlate ? 'accentInk' : segment.accent === true ? 'accent' : 'ink',
          maxLines: 1,
          ...(index === 0 && !onPlate && segment.accent !== true ? { role: 'title' as const } : {}),
        }),
      ),
      {
        gap: THESIS_SEGMENT_GAP,
        justify: centered ? 'center' : 'start',
        align: 'center',
        ...(wholePlate ? {} : { width: 'fill' as const }),
      },
    );

    if (!onPlate || wholePlate) return label;

    return card([label], {
      fill: 'accent',
      radius: 64,
      paddingX: 48,
      paddingY: 12,
      width: 'fill',
    });
  });

  const block = stack(lines, {
    gap: 0,
    align: centered ? 'center' : 'start',
    ...(wholePlate ? {} : { width: 'fill' as const }),
  });

  if (!wholePlate) return block;

  return card([block], {
    fill: 'accent',
    radius: 64,
    paddingX: 48,
    paddingY: 12,
  });
}

function decorNode(item: Extract<ResolvedFrameItem['item'], { type: 'decor' }>): TreeNode {
  if (item.shape === 'rule') return line({ color: 'muted' });
  if (item.shape === 'pill') return badge(item.text ?? '', 'surface');
  return spacer();
}

export interface CompiledShelf {
  readonly id: string;
  readonly top: number;
  readonly height: number;
}

export interface CompiledBeat {
  readonly tree: TreeNode;
  readonly thesis: ThesisFit;
  readonly shelves: readonly CompiledShelf[];
  readonly signature: string;
}

function itemSignature(item: FrameItem): string {
  const align = item.align ?? 'auto';
  if (item.type === 'thesis') return `thesis:${align}`;
  if (item.type === 'decor') return `decor:${item.shape}:${align}`;
  if (item.type === 'block') {
    return `block:${item.kind}:${item.count === undefined ? 'auto' : String(item.count)}:${align}`;
  }
  return `relation:${item.relation}/${item.variant}:${align}`;
}

/** Iconic composition signature of a plan; available before the detailer runs. */
export function frameSignature(plan: FramePlan): string {
  return plan.shelves
    .map((shelf) => `${shelf.flow}@${shelf.share.toFixed(1)}[${shelf.items.map(itemSignature).join('+')}]`)
    .join('/');
}

/** Macro signature is computed after assembly from the resolved plan. */
export function macroSignature(plan: ResolvedFramePlan): string {
  return plan.shelves
    .map(
      (shelf) =>
        `${shelf.shelf.flow}@${shelf.shelf.share.toFixed(1)}[${shelf.items.map((item) => itemSignature(item.item)).join('+')}]`,
    )
    .join('/');
}

function itemNode(item: ResolvedFrameItem, thesisNode: TreeNode, inRow: boolean): TreeNode {
  const value = item.item;
  const base =
    value.type === 'thesis'
      ? thesisNode
      : value.type === 'decor'
        ? decorNode(value)
        : 'node' in item
          ? item.node
          : spacer();
  const { align, justify, padding, paddingX, paddingY, share } = value;
  return wrapItem(
    base,
    {
      ...(align === undefined ? {} : { align }),
      ...(justify === undefined ? {} : { justify }),
      ...(padding === undefined ? {} : { padding }),
      ...(paddingX === undefined ? {} : { paddingX }),
      ...(paddingY === undefined ? {} : { paddingY }),
      ...(share === undefined ? {} : { share }),
    },
    inRow,
  );
}

interface WrapProps {
  readonly share?: number;
  readonly align?: 'start' | 'center' | 'end' | 'stretch';
  readonly justify?: 'start' | 'center' | 'end' | 'between';
  readonly padding?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
}

function wrapItem(node: TreeNode, props: WrapProps, inRow: boolean): TreeNode {
  if (Object.keys(props).length === 0) return node;
  const width = inRow && props.share !== undefined ? {} : { width: 'fill' as const };
  return stack([node], { ...width, ...props });
}

function compileShelf(shelf: ResolvedFrameShelf, thesisNode: TreeNode): TreeNode {
  const value = shelf.shelf;
  const flowRow = value.flow === 'row';
  const nodes = shelf.items.map((item) => itemNode(item, thesisNode, flowRow));
  const only = nodes[0];
  const content =
    nodes.length === 0
      ? spacer()
      : nodes.length === 1 && !flowRow && only !== undefined
        ? only
        : flowRow
          ? row(nodes, {
              gap: value.gap ?? 16,
              width: 'fill',
              align: 'stretch',
              grow: 1,
            })
          : stack(nodes, { gap: value.gap ?? 16, width: 'fill', align: 'stretch' });

  const defaultSidePadding =
    value.padding === undefined && value.paddingX === undefined && shelf.items.length > 0
      ? { paddingX: 32 }
      : {};

  return stack([content], {
    share: value.share,
    width: 'fill',
    ...(value.align === undefined ? {} : { align: value.align }),
    ...(value.justify === undefined ? {} : { justify: value.justify }),
    ...(value.padding === undefined ? {} : { padding: value.padding }),
    ...defaultSidePadding,
    ...(value.paddingX === undefined ? {} : { paddingX: value.paddingX }),
    ...(value.paddingY === undefined ? {} : { paddingY: value.paddingY }),
  });
}

export function compileBeat(input: ResolvedFramePlan): CompiledBeat {
  const fit = fitThesis(input.thesis.lines, CANVAS.width * THESIS_FILL);
  const thesisNode = buildThesis(input.thesis, fit.token);
  const total = input.shelves.reduce((sum, shelf) => sum + shelf.shelf.share, 0);

  let cursor = 0;
  const shelves: CompiledShelf[] = input.shelves.map((entry) => {
    const height = entry.shelf.share / total;
    const compiled: CompiledShelf = { id: entry.shelf.id, top: cursor, height };
    cursor += height;
    return compiled;
  });

  const children = input.shelves.map((shelf) => compileShelf(shelf, thesisNode));
  const tree = stack(children, { width: 'fill', grow: 1, align: 'stretch' });

  return { tree, thesis: fit, shelves, signature: macroSignature(input) };
}
