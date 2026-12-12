import { describe, expect, it } from 'vitest';
import { resolveIconSize, treeIssues, type TreeNode } from '../tree/schema.js';
import { StorySpecError, compileFrame, compileStory, planFrame, planStory } from './compile.js';
import { FRAME_EXAMPLES } from './examples.js';
import { RECIPES } from './recipes.js';
import { STORY_NAMES, type FrameRequest, type StoryRequest } from './schema.js';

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
  },
} satisfies StoryRequest;

const frame = (...forms: StoryRequest[]): FrameRequest => ({ forms });

const small = (title: string): StoryRequest => ({
  story: 'settings',
  variant: 'list',
  slots: {
    title,
    rows: [
      { emoji: '⚡', label: 'Скорость', value: '1 Гбит/с' },
      { emoji: '💾', label: 'Бэкап', value: '24 часа' },
      { emoji: '🎧', label: 'Поддержка', value: '24/7' },
    ],
  },
});

const texts = (node: TreeNode): Array<{ value: string; token: string }> => {
  if (node.type === 'text') return [{ value: node.value, token: node.token }];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => texts(child));
};

const icons = (node: TreeNode): number[] => {
  if (node.type === 'icon') return [resolveIconSize(node.size)];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => icons(child));
};

const cards = (node: TreeNode): number => {
  if (node.type === 'card') return 1 + node.children.reduce((sum, child) => sum + cards(child), 0);
  if (!('children' in node)) return 0;

  return node.children.reduce((sum, child) => sum + cards(child), 0);
};

const grids = (node: TreeNode): Array<{ columns: number | undefined; rows: number | undefined }> => {
  if (node.type === 'grid') {
    return [
      { columns: node.columns, rows: node.rows },
      ...node.children.flatMap((child) => grids(child)),
    ];
  }
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => grids(child));
};

const layouts = (node: TreeNode): string[] => {
  const own = node.type === 'row' || node.type === 'grid' ? [node.type] : [];
  if (!('children' in node)) return own;

  return [...own, ...node.children.flatMap((child) => layouts(child))];
};

describe('story compiler', () => {
  it('compiles a hero as a full-bleed frame with a stable key', () => {
    const built = compileFrame(frame(HERO));

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('hero/number/large/1');
    expect(built.placement).toEqual({ width: 'full', anchor: 'auto', align: 'center' });
    expect(texts(built.tree)).toContainEqual({ value: '1 Гбит/с', token: 'poster' });
  });

  it('compiles settings with the xlarge unit scale', () => {
    const built = compileFrame(frame(SETTINGS));

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('settings/list/xlarge/5');
    expect(built.forms[0]?.count).toBe(5);
    expect(texts(built.tree)).toContainEqual({ value: '1 Гбит/с', token: 'headline' });
    expect(icons(built.tree)).toContain(56);
  });

  it('compiles a table as sections and counts them', () => {
    const built = compileFrame(frame(TABLE));

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('table/sections/regular/3');
    expect(built.forms[0]?.count).toBe(3);
    expect(cards(built.tree)).toBeGreaterThanOrEqual(3);
  });

  it('compiles a gallery as a two-column grid', () => {
    const built = compileFrame(frame(GALLERY));

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.key).toBe('gallery/grid/regular/6');
    expect(built.forms[0]?.count).toBe(6);
    expect(grids(built.tree).some((grid) => grid.columns === 2)).toBe(true);
  });

  it('is deterministic', () => {
    expect(compileFrame(frame(TABLE))).toEqual(compileFrame(frame(TABLE)));
  });

  it('compiles one form without a body layout', () => {
    const built = compileFrame(frame(SETTINGS));

    expect(built.layout).toEqual({ kind: 'single' });
    expect(built.forms).toHaveLength(1);
  });
});

describe('multi-zone body', () => {
  it('puts two vertical forms into columns', () => {
    const built = compileFrame({
      frameTitle: 'Сравните тарифы',
      forms: [small('Старт'), small('Pro')],
    });

    expect(built.layout).toEqual({ kind: 'columns' });
    expect(built.forms.map((form) => form.unitScale)).toEqual(['regular', 'regular']);
    expect(layouts(built.tree)).toContain('row');
    expect(built.key).toContain('columns:');
    expect(treeIssues(built.tree)).toEqual([]);
  });

  it('puts two wide forms into rows', () => {
    const two = {
      ...TABLE,
      slots: { ...TABLE.slots, sections: TABLE.slots.sections.slice(0, 2) },
    } satisfies StoryRequest;
    const built = compileFrame(frame(two, two));

    expect(built.layout).toEqual({ kind: 'rows', count: 2 });
    expect(built.forms.map((form) => form.unitScale)).toEqual(['compact', 'compact']);
  });

  it('puts three forms into three rows', () => {
    const built = compileFrame(frame(small('Раз'), small('Два'), small('Три')));

    expect(built.layout).toEqual({ kind: 'rows', count: 3 });
    expect(built.forms.map((form) => form.unitScale)).toEqual([
      'regular',
      'regular',
      'regular',
    ]);
  });

  it('puts four forms into a 2×2 grid', () => {
    const built = compileFrame(frame(small('Раз'), small('Два'), small('Три'), small('Четыре')));

    expect(built.layout).toEqual({ kind: 'grid' });
    expect(built.forms.map((form) => form.unitScale)).toEqual([
      'regular',
      'regular',
      'regular',
      'regular',
    ]);
    expect(grids(built.tree)).toContainEqual({ columns: 2, rows: 2 });
  });

  it('refuses three wide forms', () => {
    expect(() => compileFrame(frame(TABLE, TABLE, TABLE))).toThrow(StorySpecError);
    expect(planFrame(frame(TABLE, TABLE, TABLE)).issues.join(' ')).toContain('at most 2 zones');
  });

  it('refuses a full-bleed hero next to another form', () => {
    const plan = planFrame(frame(HERO, small('Pro')));

    expect(plan.issues.join(' ')).toContain('cannot share the body');
  });

  it('refuses more than four forms', () => {
    const plan = planFrame(frame(small('1'), small('2'), small('3'), small('4'), small('5')));

    expect(plan.request).toBeNull();
    expect(plan.issues.join(' ')).toContain('forms');
  });
});

const rowsForm = (count: number): StoryRequest => ({
  story: 'settings',
  variant: 'list',
  slots: {
    title: 'Тариф',
    rows: Array.from({ length: count }, (_, index) => ({
      emoji: '•',
      label: `Строка ${String(index + 1)}`,
      value: '1',
    })),
  },
});

describe('zone capacity', () => {
  it('refuses five rows in three rows', () => {
    const plan = planFrame(frame(rowsForm(5), rowsForm(5), rowsForm(5)));

    expect(plan.issues.join(' ')).toContain('at most 4 rows in rows3');
  });

  it('allows four rows in three rows', () => {
    expect(planFrame(frame(rowsForm(4), rowsForm(4), rowsForm(4))).issues).toEqual([]);
  });

  it('refuses three sections in two rows', () => {
    expect(planFrame(frame(TABLE, TABLE)).issues.join(' ')).toContain(
      'at most 2 sections in rows2',
    );
  });

  it('allows five rows in a 2×2 grid', () => {
    expect(
      planFrame(frame(rowsForm(5), rowsForm(5), rowsForm(5), rowsForm(5))).issues,
    ).toEqual([]);
  });
});

describe('recipe forms', () => {
  it('compiles profile, pricing and poll as recipes', () => {
    const profile = compileFrame(FRAME_EXAMPLES.profile);
    const pricing = compileFrame(FRAME_EXAMPLES.pricing);
    const poll = compileFrame(FRAME_EXAMPLES.poll);

    expect(profile.key).toBe('profile/facets/large/3');
    expect(profile.forms[0]?.count).toBe(3);
    expect(pricing.key).toBe('pricing/tiers/regular/3');
    expect(pricing.forms[0]?.count).toBe(3);
    expect(poll.key).toBe('poll/bars/regular/3');
    expect(poll.forms[0]?.count).toBe(3);
    expect(treeIssues(profile.tree)).toEqual([]);
  });

  it('keeps every list-like form a data recipe, not a build function', () => {
    const recipes = Object.values(RECIPES);

    expect(recipes).toHaveLength(STORY_NAMES.length - 1);
    for (const recipe of recipes) {
      expect(recipe.sections.length).toBeGreaterThan(0);
      expect('build' in recipe).toBe(false);
    }
  });
});

describe('block forms', () => {
  const CARDS = Array.from({ length: 5 }, (_, index) => ({
    emoji: ['🙂', '⚡', '💾', '🎧', '📡'][index] ?? '•',
  }));

  const request = (params: Record<string, unknown> = {}): FrameRequest =>
    ({
      frameTitle: 'Команда',
      forms: [{ blocks: [{ block: 'cards', params }], slots: { cards: CARDS } }],
    }) as FrameRequest;

  it('compiles an author-mode block form', () => {
    const built = compileFrame(request({ layout: 'row', leading: 'circle', trailing: 'plus' }));

    expect(built.forms[0]?.story).toBeNull();
    expect(built.forms[0]?.count).toBe(5);
    expect(built.key).toBe('blocks/cards/large/5');
    expect(treeIssues(built.tree)).toEqual([]);
  });

  it('refuses an unknown block', () => {
    const plan = planFrame({
      forms: [{ blocks: [{ block: 'gallery-wall' }], slots: {} }],
    });

    expect(plan.issues.join(' ')).toContain('unknown block');
  });

  it('refuses an unknown block parameter', () => {
    const plan = planFrame({
      forms: [
        {
          blocks: [{ block: 'cards', params: { trailing: 'star' } }],
          slots: { cards: CARDS },
        },
      ],
    });

    expect(plan.issues.length).toBeGreaterThan(0);
  });

  it('refuses a grid with an odd count', () => {
    const plan = planFrame(request({ layout: 'grid2' }));

    expect(plan.issues.join(' ')).toContain('even count');
  });

  it('refuses a labeled row with more than three cards', () => {
    const plan = planFrame({
      forms: [
        {
          blocks: [{ block: 'cards', params: { layout: 'row' } }],
          slots: {
            cards: Array.from({ length: 4 }, (_, index) => ({
              emoji: '•',
              label: `Карточка ${String(index + 1)}`,
            })),
          },
        },
      ],
    });

    expect(plan.issues.join(' ')).toContain('at most 3');
  });

  it('refuses a block form next to another form', () => {
    const plan = planFrame({
      forms: [
        { blocks: [{ block: 'cards' }], slots: { cards: CARDS } },
        { blocks: [{ block: 'cards' }], slots: { cards: CARDS } },
      ],
    });

    expect(plan.issues.join(' ')).toContain('whole frame');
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
