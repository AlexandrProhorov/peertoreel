import { describe, expect, it } from 'vitest';
import { frameIssues } from '../tree/frames.js';
import { treeIssues } from '../tree/schema.js';
import { buildChat, buildComparison, buildPushList } from './build.js';

const chatSlots = {
  title: 'Поддержка',
  messages: [
    { from: 'client' as const, text: 'Почему списали 990 ₽?' },
    { from: 'support' as const, text: 'Это второй месяц подписки' },
    { from: 'client' as const, text: 'Понял' },
  ],
};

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
