import { describe, expect, it } from 'vitest';
import { treeIssues, treeNodeSchema } from '../scene-kit/tree/schema.js';
import { buildComparisonProbe } from './comparison-probe.js';

const probe = buildComparisonProbe();

describe('comparison capability probe', () => {
  it('covers the five readings without inventing a new relation', () => {
    expect(probe.map((entry) => entry.id)).toEqual([
      'duel',
      'table',
      'ranking',
      'delta',
      'tradeoff',
    ]);
    expect(probe.map((entry) => entry.verdict)).toEqual([
      'yes',
      'yes',
      'partial',
      'partial',
      'no',
    ]);
  });

  it('builds every probe tree without structural or schema failures', () => {
    for (const entry of probe) {
      expect(treeIssues(entry.tree), entry.id).toEqual([]);
      expect(treeNodeSchema.safeParse(entry.tree).success, entry.id).toBe(true);
    }
  });

  it('expresses the table with a grid and keeps the comparison roles unused', () => {
    const table = probe.find((entry) => entry.id === 'table');
    expect(table).toBeDefined();
    expect(JSON.stringify(table?.tree)).not.toContain('"role":"side"');
    expect(JSON.stringify(table?.tree)).toContain('"type":"grid"');
  });
});
