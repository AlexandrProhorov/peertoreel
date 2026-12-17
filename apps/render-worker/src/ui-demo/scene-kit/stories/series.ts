import { BLOCKS, type BlockDefinition } from './form-blocks.js';
import type { BlockFormRequest, FormRequest, FrameRequest } from './schema.js';

/**
 * The series rule for author-mode forms.
 *
 * The author writes content and may leave a block variant open. This module
 * fills only the open ones: it picks a legal layout per frame, avoids the layout
 * used by the previous frame and balances usage in a window. Content is never
 * changed, and an explicitly written variant is never overridden.
 */

export interface SeriesOptions {
  readonly seed: number;
  readonly window?: number;
  readonly maxPerWindow?: number;
}

export interface SeriesMeasurement {
  readonly frames: number;
  readonly unique: number;
  readonly adjacentRepeats: number;
  readonly maxInWindow: number;
  readonly window: number;
  readonly perLayout: Record<string, number>;
}

export interface SeriesResult {
  readonly frames: readonly FrameRequest[];
  readonly measurement: SeriesMeasurement;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const current = result[index];
    const other = result[swap];
    if (current === undefined || other === undefined) continue;
    result[index] = other;
    result[swap] = current;
  }

  return result;
}

function countInWindow(recent: readonly string[], value: string, window: number): number {
  const start = Math.max(0, recent.length - window);

  return recent.slice(start).filter((entry) => entry === value).length;
}

function slotsOf(form: BlockFormRequest): Readonly<Record<string, unknown>> {
  return typeof form.slots === 'object' && form.slots !== null
    ? (form.slots as Record<string, unknown>)
    : {};
}

function blockOf(name: string): BlockDefinition | undefined {
  return (BLOCKS as Record<string, BlockDefinition>)[name];
}

interface BlockState {
  last: string | undefined;
  recent: string[];
}

export function assignSeries(
  input: readonly FrameRequest[],
  options: SeriesOptions,
): SeriesResult {
  const window = options.window ?? 4;
  const maxPerWindow = options.maxPerWindow ?? 2;
  const random = mulberry32(options.seed);
  const state = new Map<string, BlockState>();
  const sequence: string[] = [];

  const frames = input.map((frame) => {
    const forms: FormRequest[] = frame.forms.map((form) => {
      if (!('blocks' in form)) return form;

      const slots = slotsOf(form);
      const blocks = form.blocks.map((spec) => {
        const block = blockOf(spec.block);
        const axis = block?.variants;

        if (block === undefined || axis === undefined) return spec;

        const params = spec.params ?? {};
        const current = params[axis.param];
        const stateFor = state.get(spec.block) ?? { last: undefined, recent: [] };

        if (typeof current === 'string') {
          stateFor.last = current;
          stateFor.recent.push(current);
          state.set(spec.block, stateFor);
          sequence.push(`${spec.block}/${current}`);

          return spec;
        }

        const candidates = axis.values.filter(
          (value) => block.capacity?.(slots, { ...params, [axis.param]: value }) == null,
        );
        if (candidates.length === 0) return spec;

        const shuffled = shuffle(candidates, random);
        const legal = shuffled.filter(
          (value) =>
            value !== stateFor.last && countInWindow(stateFor.recent, value, window) < maxPerWindow,
        );
        const chosen =
          legal[0] ?? shuffled.find((value) => value !== stateFor.last) ?? shuffled[0];

        if (chosen === undefined) return spec;

        stateFor.last = chosen;
        stateFor.recent.push(chosen);
        state.set(spec.block, stateFor);
        sequence.push(`${spec.block}/${chosen}`);

        return { ...spec, params: { ...params, [axis.param]: chosen } };
      });

      return { ...form, blocks };
    });

    return { ...frame, forms };
  });

  return { frames, measurement: measureSeries(sequence, window) };
}

export function measureSeries(sequence: readonly string[], window = 4): SeriesMeasurement {
  const perLayout: Record<string, number> = {};
  for (const entry of sequence) {
    perLayout[entry] = (perLayout[entry] ?? 0) + 1;
  }

  let adjacentRepeats = 0;
  for (let index = 1; index < sequence.length; index += 1) {
    if (sequence[index] === sequence[index - 1]) adjacentRepeats += 1;
  }

  let maxInWindow = 0;
  for (let start = 0; start < sequence.length; start += 1) {
    const slice = sequence.slice(start, start + window);
    const counts = new Map<string, number>();
    for (const entry of slice) counts.set(entry, (counts.get(entry) ?? 0) + 1);
    for (const count of counts.values()) maxInWindow = Math.max(maxInWindow, count);
  }

  return {
    frames: sequence.length,
    unique: new Set(sequence).size,
    adjacentRepeats,
    maxInWindow,
    window,
    perLayout,
  };
}
