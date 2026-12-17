import { describe, expect, it } from 'vitest';
import {
  BASELINES,
  buildFrame,
  buildPrompt,
  choiceIssues,
  compositionFamily,
  compositionKey,
  CONTENT_SLOTS,
  experimentIssues,
  summarize,
  R2_SLOTS,
  R2_SLOTS_SHORT,
  type DialogueChoice,
  type SampleRecord,
} from './dialogue-experiment.js';

const third: DialogueChoice = {
  preset: 'plain',
  composition: {
    orientation: 'vertical',
    grouping: 'speaker-runs',
    connection: 'line',
    distribution: 'single-track',
    speakerHighlight: 'none',
  },
};

function sample(index: number, choice: DialogueChoice | null, retries = 0): SampleRecord {
  return { index, choice, valid: choice !== null, issues: choice === null ? ['rejected'] : [], retries };
}

describe('R2 dialogue experiment', () => {
  it('keeps the content fixed and gives the model only the composition menu', () => {
    const prompt = buildPrompt();

    expect(prompt.system).toContain(R2_SLOTS.title);
    expect(prompt.system).toContain('orientation: vertical | horizontal');
    expect(prompt.system).toContain('speakerHighlight: none | client | support');
    expect(prompt.system).toContain('preset: bubble | plain | card');
    for (const baseline of BASELINES) {
      expect(prompt.system).toContain(compositionKey(baseline));
    }
  });

  it('rejects a choice that repeats a baseline', () => {
    for (const baseline of BASELINES) {
      expect(experimentIssues(baseline)).toContain(
        'incompatible: choose a composition different from the two baselines',
      );
    }
    expect(experimentIssues(third)).toEqual([]);
  });

  it('rejects a capacity violation for the fixed four replies', () => {
    const horizontal: DialogueChoice = {
      preset: 'card',
      composition: {
        orientation: 'horizontal',
        grouping: 'individual',
        connection: 'none',
        distribution: 'single-track',
        speakerHighlight: 'none',
      },
    };

    expect(choiceIssues(horizontal)).toEqual([
      'capacity: a horizontal dialogue holds 2–3 replies, got 4',
    ]);
  });

  it('builds the third frame and keeps the contract green', () => {
    const built = buildFrame(third);

    expect(built.structural).toEqual([]);
  });

  it('opens horizontal when the content has three replies', () => {
    const horizontal: DialogueChoice = {
      preset: 'plain',
      composition: {
        orientation: 'horizontal',
        grouping: 'individual',
        connection: 'none',
        distribution: 'single-track',
        speakerHighlight: 'none',
      },
    };

    expect(experimentIssues(horizontal, R2_SLOTS_SHORT)).toEqual([]);
    expect(buildFrame(horizontal, R2_SLOTS_SHORT).structural).toEqual([]);
    expect(buildPrompt(R2_SLOTS_SHORT).system).toContain('Отмена подписки');
    expect(buildPrompt(R2_SLOTS_SHORT).system).not.toContain('Спор о списании');
  });

  it('separates authorship focus from content emphasis', () => {
    const [baselineA, baselineB] = BASELINES;
    expect(baselineA).toBeDefined();
    expect(baselineB).toBeDefined();
    if (baselineA === undefined || baselineB === undefined) return;

    expect(compositionFamily(baselineA)).toBe('alternating');
    expect(compositionFamily(baselineB)).toBe('grouped');

    const focus: DialogueChoice = {
      preset: 'plain',
      composition: {
        orientation: 'vertical',
        grouping: 'individual',
        connection: 'none',
        distribution: 'single-track',
        speakerHighlight: 'support',
      },
    };

    expect(compositionFamily(focus)).toBe('focus');
    expect(buildFrame(focus).structural).toEqual([]);
  });

  it('uses the richer eight-reply dialogue on request', () => {
    const rich = CONTENT_SLOTS.rich;

    expect(rich.messages).toHaveLength(8);
    expect(buildPrompt(rich).system).toContain('Сейчас у вас активна подписка Pro.');
  });

  it('measures distribution and collapse', () => {
    const same = summarize([sample(1, third), sample(2, third), sample(3, third, 1)], 0.001);
    expect(same).toMatchObject({
      runs: 3,
      valid: 3,
      invalid: 0,
      retries: 1,
      unique: 1,
      uniqueFamilies: 1,
      families: { grouped: 3 },
      dominantShare: 1,
      collapsed: true,
    });

    const focus: DialogueChoice = {
      preset: 'plain',
      composition: {
        ...third.composition,
        grouping: 'individual',
        speakerHighlight: 'support',
      },
    };
    const varied = summarize([sample(1, third), sample(2, focus), sample(3, null)], 0.002);
    expect(varied).toMatchObject({
      runs: 3,
      valid: 2,
      invalid: 1,
      unique: 2,
      uniqueFamilies: 2,
      families: { grouped: 1, focus: 1 },
      dominantShare: 0.5,
      collapsed: false,
    });
    expect(varied.frequency).toEqual({ [compositionKey(third)]: 1, [compositionKey(focus)]: 1 });
  });
});
