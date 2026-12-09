import { describe, expect, it } from 'vitest';
import { treeIssues, type TreeNode } from '../tree/schema.js';
import { StorySpecError, compileStory, planStory } from './compile.js';
import type { StoryRequest } from './schema.js';

const HERO = {
  story: 'hero',
  variant: 'number',
  slots: {
    eyebrow: 'Что входит',
    value: '1 Гбит/с',
    note: 'скорость в тарифе',
    details: ['Бэкап — 24 часа', 'Доступ — из любой страны', 'Поддержка — круглосуточно'],
  },
} satisfies StoryRequest;

const SETTINGS = {
  story: 'settings',
  variant: 'list',
  slots: {
    title: 'Настройки',
    rows: [
      { emoji: '🔔', label: 'Уведомления', value: 'вкл', toggle: true },
      { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
      { emoji: '💾', label: 'Бэкап', value: '24 часа' },
      { emoji: '🎧', label: 'Поддержка', value: '24/7' },
      { emoji: '🚪', label: 'Выйти', value: '›' },
    ],
    footer: 'изменения сохраняются автоматически',
  },
} satisfies StoryRequest;

const TABLE = {
  story: 'table',
  variant: 'sections',
  slots: {
    title: 'Сравнение',
    headers: ['Функция', 'Старт', 'Pro'],
    sections: [
      {
        title: 'Возможности',
        rows: [
          ['Места', '1', '3'],
          ['Проекты', '1', '50'],
        ],
      },
      {
        title: 'Бэкап',
        rows: [
          ['Частота', '—', '24 часа'],
          ['История', '7 дней', '30 дней'],
        ],
      },
      {
        title: 'Поддержка',
        rows: [
          ['Канал', 'чат', 'чат и телефон'],
          ['Время', '24/7', '24/7'],
        ],
      },
    ],
    footer: 'данные тарифа',
  },
} satisfies StoryRequest;

const GALLERY = {
  story: 'gallery',
  variant: 'grid',
  slots: {
    title: 'Галерея',
    tiles: [
      { emoji: '⚡', label: 'Скорость' },
      { emoji: '💾', label: 'Бэкап' },
      { emoji: '🎧', label: 'Поддержка' },
      { emoji: '🌍', label: 'Доступ' },
      { emoji: '📱', label: 'Устройства' },
      { emoji: '🔒', label: 'Защита' },
    ],
    footer: 'всё в одном тарифе',
  },
} satisfies StoryRequest;

const texts = (node: TreeNode): Array<{ value: string; token: string }> => {
  if (node.type === 'text') return [{ value: node.value, token: node.token }];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => texts(child));
};

const icons = (node: TreeNode): number[] => {
  if (node.type === 'icon') return [node.size];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => icons(child));
};

const cards = (node: TreeNode): number => {
  if (node.type === 'card') return 1 + node.children.reduce((sum, child) => sum + cards(child), 0);
  if (!('children' in node)) return 0;

  return node.children.reduce((sum, child) => sum + cards(child), 0);
};

const grids = (node: TreeNode): Array<{ columns: number | undefined }> => {
  if (node.type === 'grid') {
    return [
      { columns: node.columns },
      ...node.children.flatMap((child) => grids(child)),
    ];
  }
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => grids(child));
};

describe('story compiler', () => {
  it('compiles a hero with the large scale and a stable key', () => {
    const built = compileStory(HERO);

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('hero/number/large/1');
    expect(built.placement).toEqual({ width: 'full', anchor: 'auto', align: 'center' });
    expect(texts(built.tree)).toContainEqual({ value: '1 Гбит/с', token: 'poster' });
  });

  it('compiles settings with the large unit scale', () => {
    const built = compileStory(SETTINGS);

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('settings/list/xlarge/5');
    expect(built.count).toBe(5);
    expect(texts(built.tree)).toContainEqual({ value: '1 Гбит/с', token: 'headline' });
    expect(icons(built.tree)).toContain(56);
  });

  it('compiles a table as sections and counts them', () => {
    const built = compileStory(TABLE);

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('table/sections/regular/3');
    expect(built.count).toBe(3);
    expect(cards(built.tree)).toBeGreaterThanOrEqual(3);
  });

  it('compiles a gallery as a two-column grid', () => {
    const built = compileStory(GALLERY);

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('gallery/grid/regular/6');
    expect(built.count).toBe(6);
    expect(grids(built.tree).some((grid) => grid.columns === 2)).toBe(true);
  });

  it('is deterministic', () => {
    expect(compileStory(TABLE)).toEqual(compileStory(TABLE));
  });
});

describe('story plan', () => {
  it('accepts a valid request', () => {
    const plan = planStory(GALLERY);

    expect(plan.issues).toEqual([]);
    expect(plan.request?.story).toBe('gallery');
  });

  it('rejects an unknown story as a schema issue', () => {
    const plan = planStory({ story: 'bridge', variant: 'x', slots: {} });

    expect(plan.request).toBeNull();
    expect(plan.issues.join(' ')).toContain('story');
  });

  it('rejects a variant that does not belong to the story', () => {
    expect(planStory({ ...SETTINGS, variant: 'grid' }).issues).toContain(
      'variant: settings has no variant "grid"',
    );
  });

  it('rejects an odd gallery', () => {
    const slots = {
      ...GALLERY.slots,
      tiles: (GALLERY.slots as { tiles: unknown[] }).tiles.slice(0, 5),
    };
    const plan = planStory({ ...GALLERY, slots });

    expect(plan.issues.join(' ')).toContain('even number of tiles');
  });

  it('rejects too many table sections', () => {
    const slots = {
      ...TABLE.slots,
      sections: Array.from({ length: 5 }, () => ({
        title: 'Секция',
        rows: [['Пункт', '1', '2']],
      })),
    };
    const plan = planStory({ ...TABLE, slots });

    expect(plan.issues.join(' ')).toContain('sections');
  });

  it('throws a typed error on an invalid request', () => {
    expect(() => compileStory({ ...SETTINGS, variant: 'grid' })).toThrow(StorySpecError);
  });
});
