import { describe, expect, it } from 'vitest';
import {
  FORM_BRIEFS,
  formChoiceSchema,
  formExperimentIssues,
  formExperimentPrompt,
  summarizeForms,
  type FormSample,
} from './forms-experiment.js';

describe('forms experiment', () => {
  it('generates the menu from the schema', () => {
    const brief = FORM_BRIEFS[0];
    expect(brief).toBeDefined();
    if (brief === undefined) return;

    const prompt = formExperimentPrompt(brief);
    expect(prompt.system).toContain('card | row');
    expect(prompt.system).toContain('vertical | horizontal | grid');
    expect(prompt.system).toContain('divider и rail только для vertical');
    expect(prompt.system).toContain('vertical 2–8');
    expect(prompt.system).toContain(brief.topic);
  });

  it('treats omitted optional axes as defaults', () => {
    const parsed = formChoiceSchema.parse({
      composition: { entry: 'card', orientation: 'vertical' },
    });

    expect(parsed.composition).toMatchObject({
      entry: 'card',
      orientation: 'vertical',
      connection: 'none',
      distribution: 'start',
    });
  });

  it('reuses the compiler validator for impossible combinations', () => {
    const brief = FORM_BRIEFS[2];
    expect(brief).toBeDefined();
    if (brief === undefined) return;

    const issues = formExperimentIssues(
      {
        composition: {
          entry: 'card',
          orientation: 'horizontal',
          connection: 'divider',
          distribution: 'between',
        },
      },
      brief.slots,
    );

    expect(issues).toContain('incompatible: a horizontal form has no divider connector');
  });

  it('counts valid samples and unique keys', () => {
    const samples: FormSample[] = [
      {
        brief: 'news',
        composition: {
          entry: 'card',
          orientation: 'vertical',
          connection: 'divider',
          distribution: 'start',
        },
        valid: true,
        issues: [],
        rejections: [],
        retries: 0,
      },
      {
        brief: 'news',
        composition: {
          entry: 'card',
          orientation: 'vertical',
          connection: 'divider',
          distribution: 'start',
        },
        valid: true,
        issues: [],
        rejections: [],
        retries: 1,
      },
      {
        brief: 'receipt',
        composition: null,
        valid: false,
        issues: ['capacity'],
        rejections: ['capacity'],
        retries: 1,
      },
    ];
    const summary = summarizeForms(samples, 0.002, false);

    expect(summary).toMatchObject({
      runs: 3,
      valid: 2,
      invalid: 1,
      retries: 2,
      unique: 1,
      keys: { 'card/vertical/divider/start/': 2 },
      costUsd: 0.002,
      budgetExceeded: false,
    });
  });
});
