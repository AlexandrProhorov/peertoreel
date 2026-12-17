import { describe, expect, it } from 'vitest';
import { composeLabFrame } from './compose.js';

const dialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Первый месяц был бесплатным' },
    { from: 'support', text: 'Это уже второй месяц' },
    { from: 'client', text: 'Как отменить?' },
  ],
};

const threeMessages = {
  title: 'Отмена',
  messages: [
    { from: 'client', text: 'Почему 990 ₽?' },
    { from: 'support', text: 'Второй месяц' },
    { from: 'client', text: 'Как отменить?' },
  ],
};

describe('laboratory frame adapter', () => {
  it('composes dialogue through the composition language', () => {
    const result = composeLabFrame({
      relation: 'dialogue',
      slots: dialogueSlots,
      composition: {
        orientation: 'vertical',
        grouping: 'individual',
        connection: 'line',
        distribution: 'single-track',
      },
      preset: 'plain',
    });

    expect(result.issues).toEqual([]);
    expect(result.tree).not.toBeNull();
    expect(result.preset).toBe('plain');
    expect(result.composition).toMatchObject({ grouping: 'individual', connection: 'line' });
    expect(result.variant).toBe('plain:vertical/individual/line/single-track');
  });

  it('falls back to the documented defaults when the model omits choices', () => {
    const result = composeLabFrame({ relation: 'dialogue', slots: threeMessages });

    expect(result.issues).toEqual([]);
    expect(result.tree).not.toBeNull();
    expect(result.preset).toBe('bubble');
    expect(result.composition).toEqual({
      orientation: 'vertical',
      grouping: 'individual',
      connection: 'none',
      distribution: 'single-track',
      speakerHighlight: 'none',
    });
  });

  it('returns typed reasons instead of throwing on an invalid combination', () => {
    const tooWide = composeLabFrame({
      relation: 'dialogue',
      slots: dialogueSlots,
      composition: {
        orientation: 'horizontal',
        grouping: 'individual',
        connection: 'none',
        distribution: 'single-track',
      },
      preset: 'bubble',
    });

    expect(tooWide.tree).toBeNull();
    expect(tooWide.issues[0]).toBe('capacity: a horizontal dialogue holds 2–3 replies, got 4');

    const contradictory = composeLabFrame({
      relation: 'dialogue',
      slots: threeMessages,
      composition: {
        orientation: 'horizontal',
        grouping: 'individual',
        connection: 'none',
        distribution: 'alternating',
      },
      preset: 'bubble',
    });

    expect(contradictory.tree).toBeNull();
    expect(contradictory.issues).toContain(
      'incompatible: a horizontal dialogue cannot alternate the sides by position',
    );
  });

  it('keeps legacy relations on their named variants', () => {
    const result = composeLabFrame({
      relation: 'sequence',
      slots: {
        title: 'Как отменить',
        steps: [
          { title: 'Открыть подписку', note: 'Раздел управления' },
          { title: 'Нажать отмену', note: 'Кнопка отмены' },
          { title: 'Успеть до 5 числа', note: 'Без списаний' },
        ],
      },
    });

    expect(result.issues).toEqual([]);
    expect(result.tree).not.toBeNull();
    expect(result.variant).toBe('steps');
    expect(result.composition).toBeNull();
    expect(result.preset).toBeNull();
  });

  it('reports bad slots without a stack trace', () => {
    const result = composeLabFrame({
      relation: 'dialogue',
      slots: { title: 'Один', messages: [{ from: 'client', text: 'Реплика' }] },
    });

    expect(result.tree).toBeNull();
    expect(result.issues.length).toBeGreaterThan(0);
  });
});
