import { describe, expect, it } from 'vitest';
import { card, row, stack, text, title } from '../frames/blocks.js';
import { treeIssues } from '../tree/schema.js';
import {
  composeBubbles,
  composeTimeline,
  dialogue,
  dialogueContract,
  dialogueSlotsSchema,
  type DialogueSlots,
} from './dialogue.js';

const slots = {
  title: 'Поддержка',
  messages: [
    { from: 'client' as const, text: 'Почему списали 990 ₽?' },
    { from: 'support' as const, text: 'Это второй месяц подписки' },
    { from: 'client' as const, text: 'Понял' },
  ],
};

const oneSided: DialogueSlots = {
  title: 'Чат',
  messages: [
    { from: 'client', text: 'Первый вопрос' },
    { from: 'client', text: 'Второй вопрос' },
  ],
};

const bubble = (side: 'start' | 'end', value: string) =>
  card([text(value, 'body')], {
    width: 'fit',
    maxWidth: 75,
    role: 'bubble',
    side,
  });

describe('dialogue relation', () => {
  it('declares only variants that keep the reading order', () => {
    expect(Object.keys(dialogue.variants)).toEqual(['bubbles', 'timeline']);
    expect(dialogue.variants.bubbles?.compose).toBe(composeBubbles);
    expect(dialogue.variants.timeline?.compose).toBe(composeTimeline);

    for (const variant of Object.values(dialogue.variants)) {
      expect(variant.capacity).toEqual({ minUnits: 2, maxUnits: 5 });
    }
  });

  it('satisfies its own contract in every variant and variation', () => {
    for (const [name, variant] of Object.entries(dialogue.variants)) {
      for (const accentSide of ['left', 'right'] as const) {
        for (const avatar of [true, false]) {
          for (const titleAlign of ['left', 'center'] as const) {
            const variation = { accentSide, avatar, titleAlign };
            const tree = variant.compose(slots, variation);

            expect(treeIssues(tree), name).toEqual([]);
            expect(dialogue.contract(tree, variation), name).toEqual([]);
          }
        }
      }
    }
  });

  it('is deterministic per variant', () => {
    for (const variant of Object.values(dialogue.variants)) {
      expect(variant.compose(slots, { accentSide: 'left' })).toEqual(
        variant.compose(slots, { accentSide: 'left' }),
      );
    }
  });

  it('rejects content the relation cannot hold', () => {
    expect(dialogueSlotsSchema.safeParse({ title: 'Чат', messages: [slots.messages[0]] }).success).toBe(
      false,
    );
  });

  it('requires both sides of the conversation', () => {
    expect(dialogueContract(composeBubbles(oneSided), {})).toContain(
      'chat needs at least one right-aligned bubble',
    );
    expect(composeTimeline(oneSided)).toBeDefined();
  });

  it('rejects a composition that splits the sequence into parallel groups', () => {
    const split = stack([
      title('Чат', 'left'),
      row([stack([bubble('end', 'Да')]), stack([bubble('start', 'Ок')])]),
    ]);

    expect(dialogueContract(split, {})).toContain(
      'dialogue must read as one sequence: units are split across parallel groups (row)',
    );
  });

  it('checks semantics, not a specific layout', () => {
    const tree = composeTimeline(slots);
    const wrapped = stack([tree]);

    expect(dialogueContract(tree, {})).toEqual([]);
    expect(dialogueContract(wrapped, {})).toEqual([]);
  });
});
