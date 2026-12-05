import { describe, expect, it } from 'vitest';
import { treeNodeSchema } from '../scene-kit/tree/schema.js';
import { buildComparisonMatrix } from './comparison-matrix.js';

const matrix = buildComparisonMatrix();

describe('comparison deterministic matrix', () => {
  it('covers every view and both value encodings', () => {
    const views = new Set(matrix.cases.map((entry) => entry.composition.view));
    const encodings = new Set(matrix.cases.map((entry) => entry.composition.valueEncoding));
    const fixtures = new Set(matrix.cases.map((entry) => entry.fixture));

    expect(views).toEqual(new Set(['duel', 'table', 'pairwise', 'ranking', 'tradeoff']));
    expect(encodings).toEqual(new Set(['text', 'bar']));
    expect(fixtures).toEqual(
      new Set([
        'mixed',
        'three-quant',
        'prices',
        'levels',
        'dates',
        'flags',
        'sizes',
        'tradeoff',
        'six',
        'long',
      ]),
    );
  });

  it('keeps every valid composition structurally green', () => {
    for (const entry of matrix.cases) {
      expect(entry.issues, `${entry.fixture}/${entry.key}`).toEqual([]);
      expect(treeNodeSchema.safeParse(entry.tree).success, `${entry.fixture}/${entry.key}`).toBe(
        true,
      );
    }
  });

  it('records rejected combinations with reasons', () => {
    expect(matrix.invalid.length).toBeGreaterThan(0);
    for (const entry of matrix.invalid) {
      expect(entry.reasons.length, `${entry.fixture}/${entry.key}`).toBeGreaterThan(0);
    }
  });

  it('rejects a wide table with a typed capacity reason', () => {
    const wide = matrix.invalid.find(
      (entry) => entry.fixture === 'mixed' && entry.key.startsWith('table/objects-rows'),
    );

    expect(wide?.reasons).toContain(
      'capacity: table supports at most 3 value columns, got 4; switch orientation or drop a criterion',
    );
  });

  it('includes bars, quadrants and both table orientations', () => {
    expect(matrix.cases.some((entry) => entry.composition.valueEncoding === 'bar')).toBe(true);
    expect(
      matrix.cases.some((entry) => entry.composition.quadrants === 'mid'),
    ).toBe(true);
    expect(
      matrix.cases.some(
        (entry) =>
          entry.composition.view === 'table' && entry.composition.orientation === 'criteria-rows',
      ),
    ).toBe(true);
  });

  it('marks representative stills', () => {
    expect(matrix.stills.length).toBeGreaterThanOrEqual(6);
  });
});
