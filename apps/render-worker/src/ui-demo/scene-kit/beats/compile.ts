import { CANVAS } from '../platform.js';
import { card, row, spacer, stack, text } from '../frames/blocks.js';
import type { TreeNode, TreeToken } from '../tree/schema.js';
import { TYPE_SCALE } from '../typography.js';
import { beatPlanSchema, type BeatPlan, type ThesisLine, type ThesisPlan } from './plan.js';

/**
 * The beat compiler: plan -> tree.
 *
 * It owns three decisions the frame vocabulary cannot make for itself:
 * - thesis size is fitted to the frame width instead of picked from a token;
 * - shelves take exact shares of the frame height (`share` on layout nodes);
 * - a thesis may be painted as an accent plate (the lime pill).
 * Nothing here knows a topic; content arrives as plan blocks.
 */

/** The thesis should fill 80–95% of the canvas width; keep a real side margin. */
export const THESIS_FILL = 0.9;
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

export interface CompiledShelf {
  readonly role: BeatPlan['shelves'][number]['role'];
  readonly top: number;
  readonly height: number;
}

export interface CompiledBeat {
  readonly tree: TreeNode;
  readonly thesis: ThesisFit;
  readonly shelves: readonly CompiledShelf[];
}

export function compileBeat(input: BeatPlan): CompiledBeat {
  const plan = beatPlanSchema.parse(input);
  const fit = fitThesis(plan.thesis.lines, CANVAS.width * THESIS_FILL);
  const thesisNode = buildThesis(plan.thesis, fit.token);
  const total = plan.shelves.reduce((sum, shelf) => sum + shelf.share, 0);

  let cursor = 0;
  const shelves: CompiledShelf[] = plan.shelves.map((shelf) => {
    const height = shelf.share / total;
    const entry: CompiledShelf = { role: shelf.role, top: cursor, height };
    cursor += height;
    return entry;
  });

  const children = plan.shelves.map((shelf) => {
    const content =
      shelf.role === 'thesis' ? thesisNode : shelf.role === 'air' ? spacer() : shelf.block;
    if (content === undefined) throw new Error(`beat shelf ${shelf.role} has no content`);

    return stack([content], {
      share: shelf.share,
      width: 'fill',
      ...(shelf.align === undefined ? {} : { align: shelf.align }),
      ...(shelf.justify === undefined ? {} : { justify: shelf.justify }),
      ...(shelf.padding === undefined ? {} : { padding: shelf.padding }),
      ...(shelf.paddingX === undefined ? {} : { paddingX: shelf.paddingX }),
      ...(shelf.paddingY === undefined ? {} : { paddingY: shelf.paddingY }),
    });
  });

  const tree = stack(children, { width: 'fill', grow: 1, align: 'stretch' });

  return { tree, thesis: fit, shelves };
}
