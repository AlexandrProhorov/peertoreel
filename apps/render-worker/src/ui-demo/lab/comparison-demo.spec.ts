import { describe, expect, it } from 'vitest';
import { buildComparisonDemo } from './comparison-demo.js';

const demo = buildComparisonDemo();

describe('comparison demo', () => {
  it('builds the seven Level 1 readings', () => {
    expect(demo.map((entry) => entry.id)).toEqual([
      'table',
      'table-transposed',
      'bars',
      'duel',
      'pairwise',
      'ranking',
      'bars-ranking',
      'ranking-ordinal',
      'temporal',
      'tradeoff',
    ]);
  });

  it('keeps every demo case green', () => {
    for (const entry of demo) {
      expect(entry.issues, entry.id).toEqual([]);
    }
  });
});
