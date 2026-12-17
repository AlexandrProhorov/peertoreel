import { CANVAS, PLATFORM_OVERLAY } from '../platform.js';
import { badge, card, line, row, spacer, stack, text } from '../frames/blocks.js';
import type { TreeNode, TreeToken } from '../tree/schema.js';
import { TYPE_SCALE } from '../typography.js';
import type {
  FrameBand,
  FrameItem,
  FramePlan,
  ResolvedFrameBand,
  ResolvedFrameItem,
  ResolvedFramePlan,
  ResolvedFrameShelf,
  FrameTextItem,
  ThesisLine,
  ThesisPlan,
} from './plan.js';
import { compositeSignature } from './composite.js';

/**
 * The frame compiler: resolved free plan -> tree.
 *
 * It owns the frame skeleton the model cannot change:
 * - dead zones at the top and bottom (platform UI overlays);
 * - the 3/10/3 vertical weights: header thesis, body content, footer anchor;
 * - thesis size fitted to the frame width instead of picked from a token;
 * - an accent thesis plate (the lime pill) with real side margins;
 * - default horizontal padding for content shelves;
 * - proportional shares for the free body shelves.
 */

/** The thesis stays inside the 32 px band margins. */
export const THESIS_FILL = 0.9;
export const THESIS_TOKENS: readonly TreeToken[] = ['poster', 'display', 'headline', 'card', 'caption'];
export const THESIS_SEGMENT_GAP = 16;

/** Platform dead zones: top search bar/overlay, bottom caption/description area. */
export const FRAME_SAFE_TOP = 160;
export const FRAME_SAFE_BOTTOM = PLATFORM_OVERLAY.bottom;
export const FRAME_BAND_WEIGHTS = { header: 3, body: 10, footer: 3 } as const;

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

export function fitThesis(
  lines: readonly ThesisLine[],
  maxWidth: number,
  maxHeight = Number.POSITIVE_INFINITY,
): ThesisFit {
  for (const token of THESIS_TOKENS) {
    const scale = TYPE_SCALE[token as keyof typeof TYPE_SCALE];
    const fontSize = scale.fontSize;
    const widths = lines.map((line) => lineWidth(line, fontSize));
    const widest = Math.max(...widths);
    const height = lines.length * fontSize * scale.lineHeight;
    if (widest <= maxWidth && height <= maxHeight) {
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

function decorNode(item: Extract<FrameItem, { type: 'decor' }>): TreeNode {
  if (item.shape === 'rule') return line({ color: 'muted' });
  if (item.shape === 'pill') return badge(item.text ?? '', 'surface');
  return spacer();
}

const TEXT_TOKEN_ORDER: readonly TreeToken[] = ['display', 'headline', 'card', 'body', 'caption'];

function fitTextToken(
  preferred: TreeToken,
  lines: readonly ThesisLine[],
): TreeToken {
  let start = TEXT_TOKEN_ORDER.indexOf(preferred);
  if (start < 0) start = 0;
  for (let index = start; index < TEXT_TOKEN_ORDER.length; index += 1) {
    const token = TEXT_TOKEN_ORDER[index];
    if (token === undefined) continue;
    const fontSize = TYPE_SCALE[token as keyof typeof TYPE_SCALE].fontSize;
    const widest = Math.max(...lines.map((line) => lineWidth(line, fontSize)));
    if (widest <= CANVAS.width * 0.84) return token;
  }
  return 'caption';
}

function textItemNode(item: FrameTextItem): TreeNode {
  const defaults =
    item.role === 'quote'
      ? { token: 'display', align: 'center', color: 'ink', weight: 800 }
      : item.role === 'note'
        ? { token: 'caption', align: 'left', color: 'muted', weight: 500 }
        : item.role === 'accent'
          ? { token: 'headline', align: 'center', color: 'accent', weight: 800 }
          : { token: 'body', align: 'center', color: 'ink', weight: 600 };
  const token = fitTextToken(item.token ?? (defaults.token as TreeToken), item.lines);
  const centered = (item.align ?? defaults.align) === 'center';
  const color = item.color ?? (defaults.color as 'ink' | 'muted' | 'accent' | 'accentInk');
  const weight = item.weight ?? (defaults.weight as 400 | 500 | 600 | 700 | 800);
  const lines = item.lines.map((entry) => {
    const onPlate = entry.plate === 'accent';
    const label = row(
      entry.segments.map((segment) =>
        text(segment.text, token, {
          color: onPlate ? 'accentInk' : segment.accent === true ? 'accent' : color,
          weight,
          align: centered ? 'center' : 'left',
          maxLines: 1,
        }),
      ),
      {
        gap: 16,
        justify: centered ? 'center' : 'start',
        align: 'center',
        ...(onPlate ? {} : { width: 'fill' as const }),
      },
    );
    return onPlate
      ? card([label], { fill: 'accent', radius: 64, paddingX: 48, paddingY: 12, width: 'fill' })
      : label;
  });
  return stack(lines, { gap: 0, align: centered ? 'center' : 'start', width: 'fill' });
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
  if (item.type === 'text') return `text:${item.role}:${align}`;
  if (item.type === 'decor') return `decor:${item.shape}:${align}`;
  if (item.type === 'composite') return `composite:${compositeSignature(item.blueprint)}:${align}`;
  if (item.type === 'ui') return `ui:${compositeSignature(item.blueprint)}:${align}`;
  if (item.type === 'block') {
    return `block:${item.kind}:${item.count === undefined ? 'auto' : String(item.count)}:${align}`;
  }
  return `relation:${item.relation}/${item.variant}:${align}`;
}

/** Iconic composition signature of a plan; available before the detailer runs. */
export function frameSignature(plan: FramePlan): string {
  const header = `header[${plan.header.items.map(itemSignature).join('+')}]`;
  const body = plan.body.shelves
    .map((shelf) => `${shelf.flow}@${shelf.share.toFixed(1)}[${shelf.items.map(itemSignature).join('+')}]`)
    .join(';');
  const footer = `footer[${plan.footer.items.map(itemSignature).join('+')}]`;
  return `${header}/${body}/${footer}`;
}

/** Macro signature is computed after assembly from the resolved plan. */
export function macroSignature(plan: ResolvedFramePlan): string {
  const header = `header[${plan.header.items.map((item) => itemSignature(item.item)).join('+')}]`;
  const body = plan.body
    .map((shelf) => `${shelf.shelf.flow}@${shelf.shelf.share.toFixed(1)}[${shelf.items.map((item) => itemSignature(item.item)).join('+')}]`)
    .join(';');
  const footer = `footer[${plan.footer.items.map((item) => itemSignature(item.item)).join('+')}]`;
  return `${header}/${body}/${footer}`;
}

function itemNode(item: ResolvedFrameItem, thesisNode: TreeNode, inRow: boolean): TreeNode {
  const value = item.item;
  const base =
    value.type === 'thesis'
      ? thesisNode
      : value.type === 'text'
        ? textItemNode(value)
        : value.type === 'decor'
          ? decorNode(value)
          : 'node' in item
            ? item.node
            : spacer();
  const { justify, padding, paddingX, paddingY, share } = value;
  const align =
    value.type === 'text'
      ? value.align === 'center'
        ? 'center'
        : value.align === 'left'
          ? 'start'
          : undefined
      : value.align;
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

function bandContent(
  band: Omit<FrameBand, 'items'>,
  items: readonly ResolvedFrameItem[],
  thesisNode: TreeNode,
): TreeNode {
  const flowRow = band.flow === 'row';
  const nodes = items.map((item) => itemNode(item, thesisNode, flowRow));
  if (nodes.length === 0) return spacer();
  if (nodes.length === 1) {
    const only = nodes[0];
    if (only !== undefined) return only;
  }
  return flowRow
    ? row(nodes, {
        gap: band.gap ?? 16,
        width: 'fill',
        align: 'center',
        justify: band.justify ?? 'center',
      })
    : stack(nodes, { gap: band.gap ?? 16, width: 'fill', align: band.align ?? 'stretch' });
}

function compileBand(
  resolved: ResolvedFrameBand,
  thesisNode: TreeNode,
  place: 'header' | 'footer',
): TreeNode {
  const band = resolved.band;
  const content = bandContent(band, resolved.items, thesisNode);
  const hasContent = resolved.items.length > 0;
  const side = band.paddingX ?? band.padding ?? (hasContent ? 32 : undefined);
  return stack([content], {
    width: 'fill',
    align: band.align ?? (place === 'footer' ? 'center' : 'stretch'),
    justify: 'center',
    ...(band.padding === undefined ? {} : { padding: band.padding }),
    ...(side === undefined ? {} : { paddingX: side }),
    ...(band.paddingY === undefined ? {} : { paddingY: band.paddingY }),
  });
}

function compileShelf(shelf: ResolvedFrameShelf, thesisNode: TreeNode): TreeNode {
  const value = shelf.shelf;
  const content = bandContent(value, shelf.items, thesisNode);
  const side = value.paddingX ?? value.padding ?? (shelf.items.length > 0 ? 32 : undefined);

  return stack([content], {
    share: value.share,
    width: 'fill',
    align: value.align ?? 'stretch',
    justify: value.justify ?? 'center',
    ...(value.padding === undefined ? {} : { padding: value.padding }),
    ...(side === undefined ? {} : { paddingX: side }),
    ...(value.paddingY === undefined ? {} : { paddingY: value.paddingY }),
  });
}

function bandShares(): { top: number; header: number; body: number; footer: number; bottom: number } {
  const usable = CANVAS.height - FRAME_SAFE_TOP - FRAME_SAFE_BOTTOM;
  const weightTotal = FRAME_BAND_WEIGHTS.header + FRAME_BAND_WEIGHTS.body + FRAME_BAND_WEIGHTS.footer;
  const header = (usable * FRAME_BAND_WEIGHTS.header) / weightTotal;
  const body = (usable * FRAME_BAND_WEIGHTS.body) / weightTotal;
  const footer = (usable * FRAME_BAND_WEIGHTS.footer) / weightTotal;
  return {
    top: FRAME_SAFE_TOP / CANVAS.height,
    header: header / CANVAS.height,
    body: body / CANVAS.height,
    footer: footer / CANVAS.height,
    bottom: FRAME_SAFE_BOTTOM / CANVAS.height,
  };
}

export function compileBeat(input: ResolvedFramePlan): CompiledBeat {
  const shares = bandShares();
  const fit = fitThesis(input.thesis.lines, CANVAS.width * THESIS_FILL, shares.header * CANVAS.height);
  const thesisNode = buildThesis(input.thesis, fit.token);
  const bodyTotal = input.body.reduce((sum, shelf) => sum + shelf.shelf.share, 0) || 1;

  const bodyTop = shares.top + shares.header;
  let cursor = bodyTop;
  const shelfInfo: CompiledShelf[] = [{ id: 'header', top: shares.top, height: shares.header }];
  for (const entry of input.body) {
    const height = (entry.shelf.share / bodyTotal) * shares.body;
    shelfInfo.push({ id: entry.shelf.id, top: cursor, height });
    cursor += height;
  }
  shelfInfo.push({ id: 'footer', top: shares.top + shares.header + shares.body, height: shares.footer });

  const normalizedBody = input.body.map((entry) => ({
    ...entry,
    shelf: { ...entry.shelf, share: entry.shelf.share / bodyTotal },
  }));
  const headerNode = stack([compileBand(input.header, thesisNode, 'header')], {
    share: shares.header,
    width: 'fill',
    align: 'stretch',
    justify: 'center',
  });
  const bodyNode = stack(normalizedBody.map((entry) => compileShelf(entry, thesisNode)), {
    share: shares.body,
    width: 'fill',
    align: 'stretch',
    gap: 16,
  });
  const footerNode = stack([compileBand(input.footer, thesisNode, 'footer')], {
    share: shares.footer,
    width: 'fill',
    align: 'stretch',
    justify: 'center',
  });
  const top = stack([spacer()], { share: shares.top, width: 'fill' });
  const bottom = stack([spacer()], { share: shares.bottom, width: 'fill' });

  const tree = stack([top, headerNode, bodyNode, footerNode, bottom], {
    width: 'fill',
    grow: 1,
    align: 'stretch',
  });

  return { tree, thesis: fit, shelves: shelfInfo, signature: macroSignature(input) };
}
