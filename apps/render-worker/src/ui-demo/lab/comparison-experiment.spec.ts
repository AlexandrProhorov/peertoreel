import { describe, expect, it } from 'vitest';
import {
  COMPARISON_FIXTURES,
  buildFrame,
  buildPrompt,
  comparisonChoiceSchema,
  comparisonKey,
  experimentIssues,
  summarize,
  type ComparisonChoice,
  type ComparisonSample,
} from './comparison-experiment.js';

const mixed = COMPARISON_FIXTURES.find((fixture) => fixture.id === 'mixed');
const flags = COMPARISON_FIXTURES.find((fixture) => fixture.id === 'flags');

describe('comparison model experiment', () => {
  it('offers the full composition menu without changing content', () => {
    expect(mixed).toBeDefined();
    if (mixed === undefined) return;

    const prompt = buildPrompt(mixed);
    expect(prompt.system).toContain('duel | table | pairwise | ranking | tradeoff');
    expect(prompt.system).toContain('valueEncoding: text | bar');
    expect(prompt.system).toContain(mixed.slots.title ?? 'mixed');
  });

  it('treats null and empty optional fields as absent', () => {
    const parsed = comparisonChoiceSchema.parse({
      view: 'table',
      orientation: '',
      valueEncoding: null,
      rankBy: null,
      xBy: '',
      yBy: null,
      quadrants: null,
    });

    expect(parsed).toEqual({ view: 'table' });
  });

  it('builds a valid chosen frame', () => {
    expect(mixed).toBeDefined();
    if (mixed === undefined) return;

    const choice: ComparisonChoice = {
      view: 'table',
      orientation: 'criteria-rows',
      valueEncoding: 'bar',
    };
    const built = buildFrame(choice, mixed.slots);

    expect(built.issues).toEqual([]);
  });

  it('rejects impossible choices with a reason', () => {
    expect(flags).toBeDefined();
    if (flags === undefined) return;

    const choice: ComparisonChoice = { view: 'tradeoff' };
    expect(experimentIssues(choice, flags.slots)).toContain(
      'incompatible: a trade-off map needs two quantitative criteria',
    );
  });

  it('summarizes views, encodings and budget', () => {
    const samples: ComparisonSample[] = [
      {
        fixture: 'mixed',
        choice: { view: 'table', valueEncoding: 'bar' },
        valid: true,
        issues: [],
        retries: 0,
      },
      {
        fixture: 'prices',
        choice: { view: 'ranking', rankBy: 'price' },
        valid: true,
        issues: [],
        retries: 1,
      },
      { fixture: 'flags', choice: null, valid: false, issues: ['rejected'], retries: 1 },
    ];
    const summary = summarize(samples, 0.001, false);

    expect(summary).toMatchObject({
      runs: 3,
      valid: 2,
      invalid: 1,
      retries: 2,
      unique: 2,
      views: { table: 1, ranking: 1 },
      encodings: { bar: 1, text: 1 },
      costUsd: 0.001,
      budgetExceeded: false,
    });
    expect(comparisonKey(samples[0]!.choice as ComparisonChoice)).toContain('table');
  });
});
