import { describe, expect, it } from 'vitest';
import { treeIssues } from '../tree/schema.js';
import { FRAME_ROW_NAMES, composeRows, rowPieces, type FrameBlock } from './frame-rows.js';

const block = (
  row: FrameBlock['row'],
  column: FrameBlock['column'],
  width: FrameBlock['width'],
): FrameBlock => ({ node: { type: 'text', value: 'Блок', token: 'body' }, row, column, width });

const grows = (pieces: ReturnType<typeof rowPieces>): Array<number | undefined> =>
  pieces.map((piece) => (piece.type === 'stack' ? piece.grow : undefined));

describe('frame rows', () => {
  it('realises a full, a half and a third width with weights', () => {
    expect(grows(rowPieces(block('top', 'start', 'full')))).toEqual([1]);
    expect(grows(rowPieces(block('top', 'start', 'half')))).toEqual([2, 2]);
    expect(grows(rowPieces(block('top', 'center', 'half')))).toEqual([1, 2, 1]);
    expect(grows(rowPieces(block('top', 'end', 'half')))).toEqual([2, 2]);
    expect(grows(rowPieces(block('top', 'start', 'third')))).toEqual([1, 2]);
    expect(grows(rowPieces(block('top', 'center', 'third')))).toEqual([1, 1, 1]);
    expect(grows(rowPieces(block('top', 'end', 'third')))).toEqual([2, 1]);
  });

  it('always builds three equal rows', () => {
    const tree = composeRows([block('middle', 'center', 'half')]);

    expect(tree.type).toBe('stack');
    if (tree.type !== 'stack') return;
    expect(tree.children).toHaveLength(FRAME_ROW_NAMES.length);
    expect(tree.children.map((child) => (child.type === 'row' ? child.grow : undefined))).toEqual([
      1, 1, 1,
    ]);
    expect(treeIssues(tree)).toEqual([]);
  });

  it('puts two blocks into different rows', () => {
    const tree = composeRows([
      block('top', 'start', 'full'),
      block('bottom', 'end', 'third'),
    ]);

    expect(tree.type).toBe('stack');
    if (tree.type !== 'stack') return;
    expect(tree.children[0]?.type).toBe('row');
    expect(tree.children[1]?.type).toBe('row');
    expect(tree.children[2]?.type).toBe('row');
  });
});
