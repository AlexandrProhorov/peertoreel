import { describe, expect, it } from 'vitest';
import { treeSceneSchema } from '../../spec.js';
import { SCALE_WIDTH, alignSelf } from './placement.js';

const base = {
  id: 'scene',
  device: 'tree' as const,
  durationSec: 2,
  tree: { type: 'text' as const, value: 'Текст', token: 'body' as const },
};

describe('frame placement', () => {
  it('maps scales to widths', () => {
    expect(SCALE_WIDTH).toEqual({
      full: '100%',
      'three-quarters': '75%',
      'two-thirds': '66.667%',
      half: '50%',
      third: '33.333%',
    });
  });

  it('maps alignments to align-self', () => {
    expect(alignSelf('start')).toBe('flex-start');
    expect(alignSelf('center')).toBe('center');
    expect(alignSelf('end')).toBe('flex-end');
  });

  it('defaults to a full-width block at the start', () => {
    const parsed = treeSceneSchema.parse(base);

    expect(parsed.scale).toBe('full');
    expect(parsed.align).toBe('start');
  });

  it('accepts a half-width centered block and rejects unknown values', () => {
    const parsed = treeSceneSchema.parse({ ...base, scale: 'half', align: 'center' });

    expect(parsed.scale).toBe('half');
    expect(parsed.align).toBe('center');
    expect(treeSceneSchema.safeParse({ ...base, scale: 'quarter' }).success).toBe(false);
    expect(treeSceneSchema.safeParse({ ...base, align: 'auto' }).success).toBe(false);
  });
});
