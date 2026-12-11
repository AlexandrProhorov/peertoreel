import { describe, expect, it } from 'vitest';
import { FRAME_BRIEFS, frameExperimentIssues, framePrompt } from './frames-experiment.js';
import { frameChoiceSchema } from './frames-experiment.js';

const brief = FRAME_BRIEFS[2];

describe('frames experiment', () => {
  it('offers zones and the two frame modes', () => {
    expect(brief).toBeDefined();
    if (brief === undefined) return;

    const prompt = framePrompt(brief);
    expect(prompt.system).toContain('full (форма на весь кадр)');
    expect(prompt.system).toContain('portal (форма как объект в клетке)');
    expect(prompt.system).toContain('top-start');
    expect(prompt.system).toContain('bottom-end');
    expect(prompt.system).toContain(brief.caption);
  });

  it('rejects a full frame with a caption', () => {
    expect(brief).toBeDefined();
    if (brief === undefined) return;

    const issues = frameExperimentIssues(
      {
        composition: {
          entry: 'card',
          orientation: 'vertical',
          connection: 'divider',
          distribution: 'start',
        },
        placement: { form: { mode: 'full' }, caption: { zone: 'bottom-center' } },
      },
      brief.slots,
    );

    expect(issues).toContain(
      'incompatible: a full-frame form cannot share the frame with a caption',
    );
  });

  it('accepts a portal frame with a caption in another cell', () => {
    expect(brief).toBeDefined();
    if (brief === undefined) return;

    const issues = frameExperimentIssues(
      {
        composition: {
          entry: 'card',
          orientation: 'vertical',
          connection: 'divider',
          distribution: 'start',
        },
        placement: {
          form: { mode: 'portal', zone: 'middle-center' },
          caption: { zone: 'bottom-center' },
        },
      },
      brief.slots,
    );

    expect(issues).toEqual([]);
  });

  it('parses a frame choice from a model answer', () => {
    const parsed = frameChoiceSchema.parse({
      composition: { entry: 'card', orientation: 'vertical' },
      placement: { form: { mode: 'portal', zone: 'top-start' } },
    });

    expect(parsed.placement.form.zone).toBe('top-start');
  });
});
