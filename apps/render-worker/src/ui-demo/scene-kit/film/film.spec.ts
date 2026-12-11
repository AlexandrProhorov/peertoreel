import { describe, expect, it } from 'vitest';
import { filmPlanSchema } from './plan.js';
import { assignVariation, filmPlanIssues } from './variation.js';

describe('variation assignment', () => {
  it('is deterministic for the same seed', () => {
    const frames = ['chat', 'push-list', 'chat'] as const;
    expect(assignVariation(frames, 'taxi-1')).toEqual(assignVariation(frames, 'taxi-1'));
  });

  it('differs between seeds at least sometimes', () => {
    const frames = ['chat', 'chat', 'chat'] as const;
    const first = assignVariation(frames, 'a');
    const second = assignVariation(frames, 'b');
    expect(JSON.stringify(first)).not.toBe(JSON.stringify(second));
  });

  it('alternates the accent side between chat frames', () => {
    const variations = assignVariation(['chat', 'chat', 'chat'], 'seed');
    expect(variations[0]?.accentSide).not.toBe(variations[1]?.accentSide);
    expect(variations[1]?.accentSide).not.toBe(variations[2]?.accentSide);
  });

  it('leaves non-chat frames without variation', () => {
    expect(assignVariation(['push-list', 'comparison'], 'seed')).toEqual([{}, {}]);
  });
});

describe('film rhythm', () => {
  it('rejects two identical frames in a row', () => {
    expect(filmPlanIssues(['chat', 'chat', 'comparison'])).toContain(
      'frame "chat" repeats at position 2',
    );
  });

  it('accepts a three-frame film without repeats', () => {
    expect(filmPlanIssues(['chat', 'push-list', 'comparison'])).toEqual([]);
  });

  it('validates the plan shape', () => {
    expect(
      filmPlanSchema.safeParse({
        title: 'Фильм',
        frames: [
          {
            id: 'a',
            frame: 'chat',
            intent: 'момент',
            narration: 'Реплика',
            slots: { title: 'Чат', messages: [{ from: 'client', text: 'Привет' }] },
          },
          {
            id: 'b',
            frame: 'chat',
            intent: 'момент',
            narration: 'Реплика',
            slots: { title: 'Чат', messages: [{ from: 'client', text: 'Привет' }] },
          },
        ],
      }).success,
    ).toBe(false);
  });
});
