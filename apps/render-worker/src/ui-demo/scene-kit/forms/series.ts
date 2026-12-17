import type { FrameSpec } from './frame-spec.js';

/**
 * Series ordering: the same content may repeat a frame type, but not twice in a
 * row. The rule is about the frame spot — mode, zone and caption cell — not the
 * form axes, so a feed and a grid in the same cell still count as one spot.
 */

export function frameSpot(spec: FrameSpec): string {
  const { form, caption } = spec.placement;

  return [form.mode, form.zone ?? '', caption?.zone ?? ''].join('/');
}

/**
 * Greedy order: take the first item whose spot differs from the last `window`
 * spots. If every remaining item repeats, keep the order — the report will show
 * the violation instead of hiding it.
 */
export function orderSeries<T>(
  items: readonly T[],
  spot: (item: T) => string,
  window = 1,
): T[] {
  const rest = [...items];
  const ordered: T[] = [];

  while (rest.length > 0) {
    const recent = ordered.slice(-window).map((entry) => spot(entry));
    const pick = rest.findIndex((entry) => !recent.includes(spot(entry)));
    const [next] = rest.splice(pick === -1 ? 0 : pick, 1);
    if (next === undefined) break;
    ordered.push(next);
  }

  return ordered;
}

/** Spots that repeat next to each other; empty when the series is clean. */
export function adjacentRepeats<T>(items: readonly T[], spot: (item: T) => string): string[] {
  const repeats: string[] = [];
  for (let index = 1; index < items.length; index += 1) {
    const previous = items[index - 1];
    const current = items[index];
    if (previous === undefined || current === undefined) continue;
    if (spot(previous) === spot(current)) repeats.push(spot(current));
  }

  return repeats;
}
