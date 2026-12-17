import type { TreeVariation } from '../tree/schema.js';

/**
 * Film level: the model proposes the frame sequence; the code owns variation.
 *
 * An optional axis is ignored by the model (it always picks the safe default),
 * so variety is assigned here from a seed. The model receives the assignment as
 * input and must respect it; the frame contract still checks the result.
 */

export const FILM_FRAMES = ['chat', 'push-list', 'comparison'] as const;
export type FilmFrame = (typeof FILM_FRAMES)[number];

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic per seed: the same film gets the same variation. */
export function assignVariation(frames: readonly FilmFrame[], seed: string): TreeVariation[] {
  let state = hashSeed(seed);
  const next = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };

  let accent: 'left' | 'right' = next() < 0.5 ? 'left' : 'right';
  let align: 'left' | 'center' = next() < 0.5 ? 'left' : 'center';

  return frames.map((frame) => {
    if (frame !== 'chat') return {};

    const variation: TreeVariation = {
      accentSide: accent,
      avatar: next() < 0.5,
      titleAlign: align,
    };

    accent = accent === 'left' ? 'right' : 'left';
    align = align === 'left' ? 'center' : 'left';

    return variation;
  });
}

/** A film is a rhythm: no frame type twice in a row, 3–5 frames. */
export function filmPlanIssues(frames: readonly FilmFrame[]): string[] {
  const issues: string[] = [];

  if (frames.length < 3 || frames.length > 5) {
    issues.push(`a film needs 3–5 frames, got ${String(frames.length)}`);
  }

  for (let index = 1; index < frames.length; index += 1) {
    if (frames[index] === frames[index - 1]) {
      issues.push(`frame "${String(frames[index])}" repeats at position ${String(index + 1)}`);
    }
  }

  return issues;
}
