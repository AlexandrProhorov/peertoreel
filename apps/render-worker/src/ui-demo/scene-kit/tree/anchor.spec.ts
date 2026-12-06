import { describe, expect, it } from 'vitest';
import { anchorJustify } from './anchor.js';
import { treeSceneSchema } from '../../spec.js';

describe('frame anchor', () => {
  it('maps anchors to justify values', () => {
    expect(anchorJustify('top')).toBe('start');
    expect(anchorJustify('middle')).toBe('center');
    expect(anchorJustify('bottom')).toBe('end');
    expect(anchorJustify('auto')).toBeNull();
  });

  it('keeps the relation choice by default', () => {
    const parsed = treeSceneSchema.parse({
      id: 'scene',
      device: 'tree',
      durationSec: 2,
      tree: { type: 'text', value: 'Текст', token: 'body' },
    });

    expect(parsed.anchor).toBe('auto');
  });

  it('accepts middle and bottom, rejects an unknown anchor', () => {
    const base = {
      id: 'scene',
      device: 'tree' as const,
      durationSec: 2,
      tree: { type: 'text' as const, value: 'Текст', token: 'body' as const },
    };

    expect(treeSceneSchema.parse({ ...base, anchor: 'middle' }).anchor).toBe('middle');
    expect(treeSceneSchema.parse({ ...base, anchor: 'bottom' }).anchor).toBe('bottom');
    expect(treeSceneSchema.safeParse({ ...base, anchor: 'diagonal' }).success).toBe(false);
  });
});
