import { describe, expect, it } from 'vitest';
import { portal } from '../frames/blocks.js';
import { treeIssues } from './schema.js';
import { FRAME_ZONES, zoneGrid, type FrameZone } from './zones.js';

describe('frame zones', () => {
  it('lists nine cells in row-major order', () => {
    expect(FRAME_ZONES).toEqual([
      'top-start',
      'top-center',
      'top-end',
      'middle-start',
      'middle-center',
      'middle-end',
      'bottom-start',
      'bottom-center',
      'bottom-end',
    ]);
  });

  it('fills empty cells with spacers and keeps the requested cells', () => {
    const tree = zoneGrid({
      'middle-center': portal([{ type: 'text', value: 'Внутри', token: 'body' }]),
      'bottom-center': { type: 'text', value: 'Подпись', token: 'caption' },
    });

    expect(tree.type).toBe('grid');
    if (tree.type !== 'grid') return;
    expect(tree.columns).toBe(3);
    expect(tree.rows).toBe(3);
    expect(tree.children).toHaveLength(9);
    expect(tree.children.filter((child) => child.type === 'spacer')).toHaveLength(7);
    expect(tree.children[4]?.type).toBe('portal');
    expect(tree.children[7]?.type).toBe('text');
    expect(treeIssues(tree)).toEqual([]);
  });

  it('accepts every zone name', () => {
    const cells: Partial<Record<FrameZone, ReturnType<typeof portal>>> = {};
    for (const zone of FRAME_ZONES) {
      cells[zone] = portal([{ type: 'text', value: zone, token: 'caption' }]);
    }

    const tree = zoneGrid(cells);
    expect(tree.type === 'grid' && tree.children.every((child) => child.type === 'portal')).toBe(
      true,
    );
  });
});
