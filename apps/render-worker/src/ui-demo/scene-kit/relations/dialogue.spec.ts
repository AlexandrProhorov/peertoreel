import { describe, expect, it } from 'vitest';
import { card, line, row, stack, text, title } from '../frames/blocks.js';
import { factsOf } from '../tree/facts.js';
import { treeIssues, type TreeNode } from '../tree/schema.js';
import {
  composeBubbles,
  composeGrouped,
  composeTimeline,
  dialogue,
  dialogueCapacityIssues,
  dialogueContract,
  dialogueSlotsSchema,
  groupAdjacent,
  speakerLabel,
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

const groupedSlots: DialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Первый месяц был бесплатным' },
    { from: 'support', text: 'Это уже второй месяц' },
    { from: 'client', text: 'Как отменить?' },
  ],
};

const oneSided: DialogueSlots = {
  title: 'Чат',
  messages: [
    { from: 'client', text: 'Первый вопрос' },
    { from: 'client', text: 'Второй вопрос' },
  ],
};

const bubble = (order: number, side: 'start' | 'end', value: string, emphasis = false) =>
  card([text(value, 'body')], {
    width: 'fit',
    maxWidth: 75,
    role: 'bubble',
    side,
    order,
    ...(emphasis ? { emphasis: true } : {}),
  });

function accentIndices(tree: TreeNode): number[] {
  return factsOf(tree)
    .cards.filter((fact) => fact.role === 'bubble')
    .map((fact, index) => (fact.emphasis === true ? index : -1))
    .filter((index) => index >= 0);
}

function ordersOf(tree: TreeNode): Array<number | undefined> {
  return factsOf(tree)
    .cards.filter((fact) => fact.role === 'bubble')
    .map((fact) => fact.order);
}

describe('dialogue relation', () => {
  it('declares only variants that keep the reading order', () => {
    expect(Object.keys(dialogue.variants)).toEqual(['bubbles', 'timeline', 'grouped']);
    expect(dialogue.variants.bubbles?.compose).toBe(composeBubbles);
    expect(dialogue.variants.timeline?.compose).toBe(composeTimeline);
    expect(dialogue.variants.grouped?.compose).toBe(composeGrouped);

    for (const variant of Object.values(dialogue.variants)) {
      expect(variant.capacity).toEqual({ minUnits: 2, maxUnits: 8 });
    }
  });

  it('satisfies its own contract in every variant and variation', () => {
    for (const [name, variant] of Object.entries(dialogue.variants)) {
      for (const content of [slots, groupedSlots]) {
        for (const accentSide of ['left', 'right'] as const) {
          for (const avatar of [true, false]) {
            for (const titleAlign of ['left', 'center'] as const) {
              const variation = { accentSide, avatar, titleAlign };
              const tree = variant.compose(content, variation);

              expect(treeIssues(tree), name).toEqual([]);
              expect(dialogue.contract(tree, variation), name).toEqual([]);
            }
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

  it('checks semantics, not a specific layout', () => {
    const tree = composeTimeline(slots);
    const wrapped = stack([tree]);

    expect(dialogueContract(tree, {})).toEqual([]);
    expect(dialogueContract(wrapped, {})).toEqual([]);
  });

  it('passes on a plain frame with no plate fill and no width cap', () => {
    const plain: TreeNode = stack(
      [
        title('Спор о списании', 'left'),
        row([bubble(0, 'start', 'Почему 990 ₽?', true)], { justify: 'start' }),
        row([bubble(1, 'end', 'Это второй месяц')], { justify: 'end' }),
      ],
      { grow: 1, padding: 24, gap: 12 },
    );

    expect(dialogueContract(plain, { accentSide: 'left' })).toEqual([]);
  });

  it('allows at most one emphasised reply', () => {
    const twoAccents: TreeNode = stack([
      title('Чат', 'left'),
      row([bubble(0, 'start', 'Да', true)], { justify: 'start' }),
      row([bubble(1, 'end', 'Нет', true)], { justify: 'end' }),
    ]);

    expect(dialogueContract(twoAccents)).toContain('chat needs at most one emphasised reply, got 2');
  });

  it('does not treat the plate fill as an accent', () => {
    const filled = stack([
      title('Чат', 'left'),
      row(
        [
          card([text('Да', 'body')], {
            width: 'fit',
            maxWidth: 75,
            fill: 'accent',
            role: 'bubble',
            side: 'start',
            order: 0,
          }),
        ],
        { justify: 'start' },
      ),
      row([bubble(1, 'end', 'Нет')], { justify: 'end' }),
    ]);

    expect(dialogueContract(filled)).toEqual([]);
    expect(dialogueContract(filled, { accentSide: 'left' })).toContain(
      'the emphasised reply must be on the left',
    );
  });

  it('carries the content emphasis into the tree unchanged', () => {
    const marked: DialogueSlots = {
      ...slots,
      messages: slots.messages.map((message, index) =>
        index === 1 ? { ...message, emphasis: true } : message,
      ),
    };

    expect(accentIndices(composeBubbles(marked))).toEqual([1]);
    expect(accentIndices(composeTimeline(marked))).toEqual([1]);
    expect(accentIndices(composeBubbles(slots))).toEqual([]);
  });

  it('rejects content that emphasises two replies', () => {
    const twoMarked = {
      title: 'Чат',
      messages: [
        { from: 'client', text: 'Да', emphasis: true },
        { from: 'support', text: 'Нет', emphasis: true },
      ],
    };

    expect(dialogueSlotsSchema.safeParse(twoMarked).success).toBe(false);
    expect(
      dialogueSlotsSchema.safeParse({
        title: 'Чат',
        messages: [
          { from: 'client', text: 'Да', emphasis: true },
          { from: 'support', text: 'Нет' },
        ],
      }).success,
    ).toBe(true);
  });

  it('keeps the legacy accent side: the last reply on that side', () => {
    expect(accentIndices(composeBubbles(slots, { accentSide: 'left' }))).toEqual([2]);
    expect(accentIndices(composeBubbles(slots, { accentSide: 'right' }))).toEqual([1]);
  });

  it('requires every unit to declare its order', () => {
    const missing = stack([
      title('Чат', 'left'),
      row([card([text('Да', 'body')], { role: 'bubble', side: 'start' })], { justify: 'start' }),
      row([bubble(1, 'end', 'Нет')], { justify: 'end' }),
    ]);

    expect(dialogueContract(missing)).toContain('dialogue units must declare their order');
  });

  it('rejects a composition that reorders the replies', () => {
    const swapped = stack([
      title('Чат', 'left'),
      row([bubble(1, 'end', 'Да')], { justify: 'start' }),
      row([bubble(0, 'start', 'Нет')], { justify: 'end' }),
    ]);

    expect(dialogueContract(swapped)).toContain(
      'dialogue must read in the declared order 0..n-1, got 1, 0',
    );
  });

  it('accepts a horizontal row in the declared order', () => {
    const horizontal = stack([
      title('Чат', 'left'),
      row([bubble(0, 'start', 'Да'), bubble(1, 'end', 'Нет')], { gap: 12 }),
    ]);

    expect(dialogueContract(horizontal)).toEqual([]);
  });
});

describe('merge operation', () => {
  it('merges only adjacent replies of the same side', () => {
    const groups = groupAdjacent(groupedSlots.messages);

    expect(groups.map((group) => group.side)).toEqual(['start', 'end', 'start']);
    expect(groups.map((group) => group.replies.map((reply) => reply.order))).toEqual([[0], [1, 2], [3]]);
  });

  it('keeps every reply and its order after grouping', () => {
    const tree = composeGrouped(groupedSlots);

    expect(dialogueContract(tree)).toEqual([]);
    expect(ordersOf(tree)).toEqual([0, 1, 2, 3]);
  });

  it('rejects grouping that pulls a non-adjacent reply into a group', () => {
    const wrongGroup = stack([
      title('Чат', 'left'),
      card([stack([bubble(0, 'start', 'Да'), bubble(2, 'start', 'Ещё')])], { width: 'fill' }),
      bubble(1, 'end', 'Нет'),
    ]);

    expect(dialogueContract(wrongGroup)).toContain(
      'dialogue must read in the declared order 0..n-1, got 0, 2, 1',
    );
  });
});

describe('engine affordances', () => {
  it('limits a horizontal dialogue by static capacity', () => {
    expect(dialogueCapacityIssues(3, 'horizontal')).toEqual([]);
    expect(dialogueCapacityIssues(4, 'horizontal')).toEqual([
      'a horizontal dialogue holds 2–3 replies, got 4',
    ]);
    expect(dialogueCapacityIssues(8, 'vertical')).toEqual([]);
    expect(dialogueCapacityIssues(9, 'vertical')).toEqual([
      'a vertical dialogue holds 2–8 replies, got 9',
    ]);
  });

  it('provides a speaker label for plain frames', () => {
    const labelled: TreeNode = stack([
      title('Чат', 'left'),
      row(
        [
          card([speakerLabel('client'), text('Да', 'body')], {
            role: 'bubble',
            side: 'start',
            order: 0,
          }),
        ],
        { justify: 'start' },
      ),
      row(
        [
          card([speakerLabel('support'), text('Нет', 'body')], {
            role: 'bubble',
            side: 'end',
            order: 1,
          }),
        ],
        { justify: 'end' },
      ),
    ]);

    expect(speakerLabel('client')).toMatchObject({
      type: 'badge',
      value: 'Клиент',
      tone: 'surface',
    });
    expect(dialogueContract(labelled)).toEqual([]);
  });

  it('accepts a vertical rail as a connection between replies', () => {
    const railed: TreeNode = stack([
      title('Чат', 'left'),
      row(
        [
          line({ axis: 'y', color: 'muted' }),
          stack([bubble(0, 'start', 'Да'), bubble(1, 'end', 'Нет')], { gap: 8, grow: 1 }),
        ],
        { gap: 8, align: 'stretch' },
      ),
    ]);

    expect(dialogueContract(railed)).toEqual([]);
  });
});
