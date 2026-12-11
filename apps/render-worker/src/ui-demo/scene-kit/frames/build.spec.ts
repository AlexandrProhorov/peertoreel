import { describe, expect, it } from 'vitest';
import { frameIssues } from '../tree/frames.js';
import { treeIssues, type TreeNode } from '../tree/schema.js';
import { FRAME_RECIPES, buildChat, buildComparison, buildPushList } from './build.js';

const chatSlots = {
  title: 'Поддержка',
  messages: [
    { from: 'client' as const, text: 'Почему списали 990 ₽?' },
    { from: 'support' as const, text: 'Это второй месяц подписки' },
    { from: 'client' as const, text: 'Понял' },
  ],
};

interface CardFact {
  readonly role: string | undefined;
  readonly side: string | undefined;
  readonly emphasis: boolean | undefined;
}

function cards(node: TreeNode, found: CardFact[] = []): CardFact[] {
  if (node.type === 'card') {
    found.push({ role: node.role, side: node.side, emphasis: node.emphasis });
  }
  if ('children' in node) {
    for (const child of node.children) cards(child, found);
  }
  return found;
}

describe('frame builders', () => {
  it('builds a chat that satisfies its contract for both accent sides', () => {
    for (const accentSide of ['left', 'right'] as const) {
      for (const avatar of [true, false]) {
        for (const titleAlign of ['left', 'center'] as const) {
          const tree = buildChat(chatSlots, { accentSide, avatar, titleAlign });
          expect(treeIssues(tree)).toEqual([]);
          expect(frameIssues(tree, 'chat', { accentSide, avatar, titleAlign })).toEqual([]);
        }
      }
    }
  });

  it('declares the chat semantics instead of leaving them to a row alignment', () => {
    const tree = buildChat(chatSlots, { accentSide: 'left', avatar: true });
    const bubbles = cards(tree);

    expect(bubbles).toHaveLength(chatSlots.messages.length);
    for (const [index, bubble] of bubbles.entries()) {
      expect(bubble.role).toBe('bubble');
      expect(bubble.side).toBe(chatSlots.messages[index]?.from === 'client' ? 'start' : 'end');
    }
    expect(bubbles.filter((bubble) => bubble.emphasis === true)).toHaveLength(1);
  });

  it('marks the chat title by meaning', () => {
    const tree = buildChat(chatSlots);
    const headline = tree.type === 'stack' ? tree.children[0] : undefined;

    expect(headline).toMatchObject({ type: 'text', role: 'title' });
  });

  it('builds a push list that satisfies its contract', () => {
    const tree = buildPushList({
      title: 'Уведомления',
      items: [
        { title: 'Покупка 100 ₽', note: 'Карта •• 4417', icon: 'ledger' as const },
        { title: 'Подписка 990 ₽', note: 'Продлена' },
        { title: 'Заказ доставлен', icon: 'envelope' as const },
      ],
    });

    expect(treeIssues(tree)).toEqual([]);
    expect(frameIssues(tree, 'push-list')).toEqual([]);
    for (const card of cards(tree)) expect(card.role).toBeUndefined();
  });

  it('builds a comparison that satisfies its contract', () => {
    const tree = buildComparison({
      title: 'Скидка 40%',
      left: { label: 'Было', value: '2 500 ₽' },
      right: { label: 'Стало', value: '1 500 ₽' },
      accent: 'right',
    });

    expect(treeIssues(tree)).toEqual([]);
    expect(frameIssues(tree, 'comparison')).toEqual([]);
  });

  it('is deterministic for the same slots', () => {
    expect(buildChat(chatSlots, { accentSide: 'left' })).toEqual(
      buildChat(chatSlots, { accentSide: 'left' }),
    );
  });
});

describe('frame recipes', () => {
  it('registers one recipe per frame', () => {
    expect(Object.keys(FRAME_RECIPES)).toEqual(['chat', 'push-list', 'comparison']);
  });

  it('composes a frame from slots through the registry', () => {
    const slots = FRAME_RECIPES.chat.slots.parse(chatSlots);
    const tree = FRAME_RECIPES.chat.compose(slots);

    expect(treeIssues(tree)).toEqual([]);
    expect(frameIssues(tree, 'chat')).toEqual([]);
  });

  it('rejects slots the recipe cannot compose', () => {
    const single = { title: 'Чат', messages: [{ from: 'client', text: 'Один' }] };

    expect(FRAME_RECIPES.chat.slots.safeParse(single).success).toBe(false);
    expect(FRAME_RECIPES['push-list'].slots.safeParse({ items: [] }).success).toBe(false);
  });
});
