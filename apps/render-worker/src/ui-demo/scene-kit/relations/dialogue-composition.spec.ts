import { describe, expect, it } from 'vitest';
import { isLeafNode, treeIssues, treeNodeSchema, type TreeCard, type TreeNode } from '../tree/schema.js';
import { TREE_PRESETS, type TreePreset } from '../tree/style.js';
import { dialogueContract, type DialogueSlots } from './dialogue.js';
import {
  DIALOGUE_PRESET_IDS,
  DialogueCompositionError,
  composeDialogue,
  validateDialogueComposition,
  type DialogueComposition,
} from './dialogue-composition.js';

const four: DialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Первый месяц был бесплатным' },
    { from: 'support', text: 'Это уже второй месяц' },
    { from: 'client', text: 'Как отменить?' },
  ],
};

const three: DialogueSlots = {
  title: 'Отмена подписки',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?' },
    { from: 'support', text: 'Это второй месяц' },
    { from: 'client', text: 'Как отменить?' },
  ],
};

const emphasized: DialogueSlots = {
  title: 'Спор о списании',
  messages: [
    { from: 'client', text: 'Почему списали 990 ₽?', emphasis: true },
    { from: 'support', text: 'Это второй месяц' },
  ],
};

const BASE: DialogueComposition = {
  orientation: 'vertical',
  grouping: 'individual',
  connection: 'none',
  distribution: 'single-track',
  speakerHighlight: 'none',
};

function walk(node: TreeNode, visit: (node: TreeNode) => void): void {
  visit(node);
  if (!isLeafNode(node)) {
    for (const child of node.children) walk(child, visit);
  }
}

function replyCards(tree: TreeNode): TreeCard[] {
  const cards: TreeCard[] = [];
  walk(tree, (node) => {
    if (node.type === 'card' && node.role === 'bubble') cards.push(node);
  });
  return cards;
}

function count(tree: TreeNode, predicate: (node: TreeNode) => boolean): number {
  let total = 0;
  walk(tree, (node) => {
    if (predicate(node)) total += 1;
  });
  return total;
}

const countRows = (tree: TreeNode): number => count(tree, (node) => node.type === 'row');
const countGroups = (tree: TreeNode): number =>
  count(tree, (node) => node.type === 'card' && node.role === undefined);
const countRails = (tree: TreeNode): number =>
  count(tree, (node) => node.type === 'line' && node.axis === 'y');
const countBadges = (tree: TreeNode): number => count(tree, (node) => node.type === 'badge');

describe('dialogue composition validation', () => {
  it('builds every compatible combination and rejects the rest with reasons', () => {
    const content = [four, three];
    let valid = 0;

    for (const slots of content) {
      for (const orientation of ['vertical', 'horizontal'] as const) {
        for (const grouping of ['individual', 'speaker-runs'] as const) {
          for (const connection of ['none', 'line'] as const) {
            for (const distribution of ['alternating', 'single-track'] as const) {
              const composition: DialogueComposition = {
                orientation,
                grouping,
                connection,
                distribution,
                speakerHighlight: 'none',
              };

              for (const presetId of DIALOGUE_PRESET_IDS) {
                const issues = validateDialogueComposition(
                  slots,
                  composition,
                  TREE_PRESETS[presetId],
                );

                if (issues.length > 0) {
                  expect(() => composeDialogue(slots, composition, presetId)).toThrow(
                    DialogueCompositionError,
                  );
                  continue;
                }

                const { tree } = composeDialogue(slots, composition, presetId);

                expect(treeIssues(tree), `${orientation}/${grouping}/${connection}/${distribution}`).toEqual(
                  [],
                );
                expect(
                  treeNodeSchema.safeParse(tree).success,
                  `${orientation}/${grouping}/${connection}/${distribution} schema`,
                ).toBe(true);
                expect(
                  dialogueContract(tree),
                  `${orientation}/${grouping}/${connection}/${distribution}`,
                ).toEqual([]);
                expect(replyCards(tree).map((card) => card.order)).toEqual(
                  slots.messages.map((_, index) => index),
                );
                valid += 1;
              }
            }
          }
        }
      }
    }

    // four: 8 vertical combinations; three: 8 vertical + 1 horizontal.
    expect(valid).toBe(51);
  });

  it('rejects a horizontal composition that cannot be read', () => {
    const preset = TREE_PRESETS.card;

    expect(validateDialogueComposition(four, { ...BASE, orientation: 'horizontal' }, preset)).toContainEqual({
      code: 'capacity',
      message: 'a horizontal dialogue holds 2–3 replies, got 4',
    });
    expect(
      validateDialogueComposition(three, { ...BASE, orientation: 'horizontal', distribution: 'alternating' }, preset),
    ).toContainEqual({
      code: 'incompatible',
      message: 'a horizontal dialogue cannot alternate the sides by position',
    });
    expect(
      validateDialogueComposition(three, { ...BASE, orientation: 'horizontal', connection: 'line' }, preset),
    ).toContainEqual({
      code: 'incompatible',
      message: 'a horizontal dialogue has no connector yet',
    });
    expect(
      validateDialogueComposition(three, { ...BASE, orientation: 'horizontal', grouping: 'speaker-runs' }, preset),
    ).toContainEqual({
      code: 'incompatible',
      message: 'a horizontal dialogue cannot merge speaker runs',
    });
  });

  it('rejects a preset that cannot show the composition requires', () => {
    const noLabel: TreePreset = {
      ...TREE_PRESETS.bubble,
      id: 'fake-plain',
      sideAffordances: ['position'],
    };
    expect(validateDialogueComposition(three, BASE, noLabel)).toContainEqual({
      code: 'affordance-missing',
      message: 'preset fake-plain cannot show the side in a single track',
    });
  });
});

describe('composition pipeline', () => {
  it('applies one operation at a time', () => {
    expect(countRows(composeDialogue(four, BASE, 'card').tree)).toBe(0);
    expect(countGroups(composeDialogue(four, BASE, 'card').tree)).toBe(0);
    expect(countRails(composeDialogue(four, BASE, 'card').tree)).toBe(0);

    expect(
      countRows(composeDialogue(four, { ...BASE, distribution: 'alternating' }, 'card').tree),
    ).toBe(4);
    expect(countGroups(composeDialogue(four, { ...BASE, grouping: 'speaker-runs' }, 'card').tree)).toBe(3);
    expect(countRails(composeDialogue(four, { ...BASE, connection: 'line' }, 'card').tree)).toBe(1);
    expect(
      countRows(composeDialogue(three, { ...BASE, orientation: 'horizontal' }, 'card').tree),
    ).toBe(1);
  });

  it('keeps units and orders stable across presets', () => {
    for (const presetId of DIALOGUE_PRESET_IDS) {
      const { tree } = composeDialogue(four, BASE, presetId);
      const cards = replyCards(tree);

      expect(cards).toHaveLength(4);
      expect(cards.map((card) => card.order)).toEqual([0, 1, 2, 3]);
      expect(cards.map((card) => card.side)).toEqual(['start', 'end', 'end', 'start']);
      expect(dialogueContract(tree)).toEqual([]);
    }
  });

  it('paints a plate only where the preset declares one', () => {
    const bubble = replyCards(composeDialogue(four, BASE, 'bubble').tree);
    const plain = replyCards(composeDialogue(four, BASE, 'plain').tree);

    expect(bubble.every((card) => card.fill === 'surface')).toBe(true);
    expect(plain.every((card) => card.fill === 'none')).toBe(true);
  });

  it('shows the side by position or by label', () => {
    expect(countBadges(composeDialogue(four, BASE, 'card').tree)).toBe(4);
    expect(
      countBadges(composeDialogue(four, { ...BASE, distribution: 'alternating' }, 'card').tree),
    ).toBe(0);
  });

  it('keeps content emphasis semantic, without colour or a marker', () => {
    const filled = replyCards(composeDialogue(emphasized, BASE, 'bubble').tree);
    expect(filled[0]?.fill).toBe('surface');
    expect(filled[0]?.marker).toBeUndefined();
    expect(filled[0]?.emphasis).toBe(true);

    const plain = composeDialogue(emphasized, BASE, 'plain').tree;
    const cards = replyCards(plain);

    expect(cards[0]?.fill).toBe('none');
    expect(cards[0]?.emphasis).toBe(true);
    expect(cards[0]?.marker).toBeUndefined();
  });
});
