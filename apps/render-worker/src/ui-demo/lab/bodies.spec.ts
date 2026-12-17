import { describe, expect, it } from 'vitest';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { bodyIssues, buildBodyFrames, BODY_MENU, type BodyChoice } from './bodies-experiment.js';

const choice: BodyChoice = {
  choices: [
    { unit: 'comparison', bodies: ['table', 'bars'] },
    { unit: 'set', bodies: ['feed', 'grid'] },
    { unit: 'sequence', bodies: ['receipt', 'rows'] },
  ],
};

describe('bodies experiment', () => {
  it('accepts six legal bodies', () => {
    expect(bodyIssues(choice)).toEqual([]);
  });

  it('rejects a body outside the unit menu', () => {
    expect(
      bodyIssues({
        choices: [
          { unit: 'comparison', bodies: ['table', 'grid'] },
          { unit: 'set', bodies: ['feed', 'grid'] },
          { unit: 'sequence', bodies: ['receipt', 'rows'] },
        ],
      }),
    ).toContain('body grid is not available for comparison');
  });

  it('rejects a repeated body and a missing unit', () => {
    expect(
      bodyIssues({
        choices: [
          { unit: 'comparison', bodies: ['table', 'table'] },
          { unit: 'set', bodies: ['feed', 'grid'] },
        ],
      }),
    ).toEqual(expect.arrayContaining(['unit comparison repeats a body', 'unit sequence is missing']));
  });

  it('builds six structurally valid frames', () => {
    const frames = buildBodyFrames(choice);

    expect(frames).toHaveLength(6);
    for (const frame of frames) {
      expect(treeIssues(frame.tree), `${frame.unit}/${frame.body}`).toEqual([]);
      expect(BODY_MENU[frame.unit]).toContain(frame.body);
    }
  });
});
