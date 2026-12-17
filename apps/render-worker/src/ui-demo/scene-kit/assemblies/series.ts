import { assemblyKey, type AssemblySpec } from './assembly.js';
import type { MaterialName, MaterialSlots } from './material.js';
import { legalAssemblies, visualKey } from './variants.js';

/**
 * Series rule: choose one legal assembly per content unit and keep the series
 * visually varied. The model writes content; this module owns the order.
 */

export interface SeriesItem {
  readonly id: string;
  readonly material: MaterialName;
  readonly slots: MaterialSlots;
}

export interface SeriesOptions {
  readonly seed: number;
  /** How many previous frames a repeated visual key may coexist with. */
  readonly window?: number;
  readonly maxPerWindow?: number;
}

export interface SeriesAssignment {
  readonly item: string;
  readonly spec: AssemblySpec;
}

export interface MeasuredSeriesEntry {
  readonly spec: AssemblySpec;
  readonly count: number;
}

export interface MeasuredSeries {
  readonly frames: number;
  readonly uniqueAssemblies: number;
  readonly uniqueVisual: number;
  readonly adjacentAssemblyRepeats: number;
  readonly adjacentVisualRepeats: number;
  readonly maxInWindow: number;
  readonly maxOrientationInWindow: number;
  readonly window: number;
  readonly perOrientation: Record<string, number>;
  readonly perDefaultForm: Record<string, number>;
  readonly perFocalForm: Record<string, number>;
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

interface RecentFrame {
  readonly visual: string;
  readonly orientation: AssemblySpec['orientation'];
}

function countInWindow(recent: readonly RecentFrame[], key: string, window: number): number {
  const start = Math.max(0, recent.length - window);

  return recent.slice(start).filter((entry) => entry.visual === key).length;
}

function countOrientation(
  recent: readonly RecentFrame[],
  orientation: AssemblySpec['orientation'],
  window: number,
): number {
  const start = Math.max(0, recent.length - window);

  return recent.slice(start).filter((entry) => entry.orientation === orientation).length;
}

export function assignAssemblies(
  items: readonly SeriesItem[],
  options: SeriesOptions,
): SeriesAssignment[] {
  const window = options.window ?? 5;
  const maxPerWindow = options.maxPerWindow ?? 2;
  const random = mulberry32(options.seed);
  const assignments: SeriesAssignment[] = [];
  const recent: RecentFrame[] = [];

  for (const item of items) {
    const pool = legalAssemblies(item.material, item.slots);
    if (pool.length === 0) throw new Error(`no legal assembly for ${item.id}`);

    const shuffled = shuffle(pool, random);
    const previous = assignments.at(-1);
    const previousKey = previous === undefined ? undefined : visualKey(previous.spec);

    const legal = shuffled.filter((spec) => {
      const key = visualKey(spec);

      return key !== previousKey && countInWindow(recent, key, window) < maxPerWindow;
    });
    const eligible =
      legal.length > 0
        ? legal
        : shuffled.filter((spec) => visualKey(spec) !== previousKey);
    const orientations = eligible.map((spec) => countOrientation(recent, spec.orientation, window));
    const leastUsed = orientations.length === 0 ? undefined : Math.min(...orientations);
    const balanced =
      leastUsed === undefined
        ? []
        : eligible.filter(
            (spec) => countOrientation(recent, spec.orientation, window) === leastUsed,
          );
    const chosen = balanced[0] ?? eligible[0] ?? shuffled[0];

    if (chosen === undefined) throw new Error(`no legal assembly for ${item.id}`);
    assignments.push({ item: item.id, spec: chosen });
    recent.push({ visual: visualKey(chosen), orientation: chosen.orientation });
  }

  return assignments;
}

export function measureSeries(
  entries: readonly MeasuredSeriesEntry[],
  window = 5,
): MeasuredSeries {
  const assemblyKeys = entries.map((entry) => assemblyKey(entry.spec, entry.count));
  const visualKeys = entries.map((entry) => visualKey(entry.spec));
  const perOrientation: Record<string, number> = {};
  const perDefaultForm: Record<string, number> = {};
  const perFocalForm: Record<string, number> = {};

  for (const entry of entries) {
    perOrientation[entry.spec.orientation] = (perOrientation[entry.spec.orientation] ?? 0) + 1;
    perDefaultForm[entry.spec.defaultForm] = (perDefaultForm[entry.spec.defaultForm] ?? 0) + 1;
    perFocalForm[entry.spec.focal.form] = (perFocalForm[entry.spec.focal.form] ?? 0) + 1;
  }

  let adjacentAssemblyRepeats = 0;
  let adjacentVisualRepeats = 0;
  for (let index = 1; index < entries.length; index += 1) {
    if (assemblyKeys[index] === assemblyKeys[index - 1]) adjacentAssemblyRepeats += 1;
    if (visualKeys[index] === visualKeys[index - 1]) adjacentVisualRepeats += 1;
  }

  let maxInWindow = 0;
  let maxOrientationInWindow = 0;
  for (let start = 0; start < entries.length; start += 1) {
    const slice = entries.slice(start, start + window);
    const counts = new Map<string, number>();
    const orientationCounts = new Map<string, number>();
    for (const [offset, entry] of slice.entries()) {
      const key = visualKeys[start + offset];
      if (key !== undefined) counts.set(key, (counts.get(key) ?? 0) + 1);
      const orientation = entry.spec.orientation;
      orientationCounts.set(orientation, (orientationCounts.get(orientation) ?? 0) + 1);
    }
    for (const count of counts.values()) maxInWindow = Math.max(maxInWindow, count);
    for (const count of orientationCounts.values()) {
      maxOrientationInWindow = Math.max(maxOrientationInWindow, count);
    }
  }

  return {
    frames: entries.length,
    uniqueAssemblies: new Set(assemblyKeys).size,
    uniqueVisual: new Set(visualKeys).size,
    adjacentAssemblyRepeats,
    adjacentVisualRepeats,
    maxInWindow,
    maxOrientationInWindow,
    window,
    perOrientation,
    perDefaultForm,
    perFocalForm,
  };
}

/** The previous frame in words: a model can avoid an exact repeat. */
export function describeAssembly(spec: AssemblySpec): string {
  const parts = [
    spec.orientation,
    spec.connection === 'none' ? 'без связки' : `связка ${spec.connection}`,
    spec.columns === undefined ? '' : `${String(spec.columns)} колонки`,
    ...(spec.orientation === 'horizontal'
      ? [`распределение ${spec.distribution}`]
      : []),
    `форма по умолчанию ${spec.defaultForm}`,
    `фокус ${spec.focal.form} на ${String(spec.focal.index + 1)} элементе`,
    spec.numbered === true ? 'с номерами' : '',
  ];

  return parts.filter((part) => part !== '').join(', ');
}
