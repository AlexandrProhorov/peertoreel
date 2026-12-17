import { describe, expect, it } from 'vitest';
import { treeIssues, treeNodeSchema } from '../scene-kit/tree/schema.js';
import { buildMatrix } from './dialogue-matrix.js';

const matrix = buildMatrix();

describe('dialogue edge-case matrix', () => {
  it('covers both content lengths, presets and composition families', () => {
    const contents = new Set(matrix.cases.map((entry) => entry.content));
    const presets = new Set(matrix.cases.map((entry) => entry.preset));
    const groupings = new Set(matrix.cases.map((entry) => entry.composition.grouping));

    expect(contents).toEqual(new Set(['short', 'long', 'five', 'tariffs', 'rich']));
    expect(presets).toEqual(new Set(['bubble', 'plain', 'card']));
    expect(groupings).toEqual(new Set(['individual', 'speaker-runs']));
    expect(matrix.scenes).toHaveLength(matrix.cases.length);
  });

  it('has no structural or schema failures', () => {
    for (const entry of matrix.cases) {
      expect(entry.structural, `${entry.content}/${entry.key}`).toEqual([]);
      expect(treeIssues(entry.tree), `${entry.content}/${entry.key}`).toEqual([]);
      expect(treeNodeSchema.safeParse(entry.tree).success, `${entry.content}/${entry.key}`).toBe(
        true,
      );
    }
  });

  it('includes the depth-7 grouped, alternating, rail case', () => {
    const thick = matrix.cases.find(
      (entry) =>
        entry.content === 'long' &&
        entry.preset === 'card' &&
        entry.composition.grouping === 'speaker-runs' &&
        entry.composition.connection === 'line' &&
        entry.composition.distribution === 'alternating',
    );

    expect(thick).toBeDefined();
    expect(thick?.structural).toEqual([]);
  });

  it('keeps horizontal only on the three-reply content', () => {
    const horizontal = matrix.cases.filter(
      (entry) => entry.composition.orientation === 'horizontal',
    );

    expect(horizontal.length).toBeGreaterThan(0);
    expect(horizontal.every((entry) => entry.content === 'short')).toBe(true);
  });

  it('includes participant focus without changing authorship', () => {
    const focus = matrix.cases.filter(
      (entry) => entry.composition.speakerHighlight === 'support',
    );

    expect(focus.length).toBeGreaterThan(0);
    for (const entry of focus) {
      expect(entry.structural).toEqual([]);
      expect(entry.tree).toBeDefined();
    }
  });

  it('marks the risky cases for stills', () => {
    expect(matrix.stills).toHaveLength(4);
    expect(matrix.cases.filter((entry) => entry.stillFrame !== null)).toHaveLength(4);
  });
});
