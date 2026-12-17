import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { framePlanSchema, seriesBriefSchema, topicBriefSchema, type FramePlan } from '@peertoreel/contracts';
import { card, text } from '../frames/blocks.js';
import { treeIssues, treeNodeSchema, type TreeNode } from '../tree/schema.js';
import {
  BeatAssemblyError,
  actualCategory,
  assembleFramePlan,
  checkFramePlan,
  detailerFillSchema,
  footerFamily,
  heroRelation,
  normalizeFramePlan,
} from './architect.js';
import { compileBeat, frameSignature, macroSignature } from './compile.js';
import { validateSeriesBrief } from './series.js';
import { planUiItem, uiBlueprintIssues, uiBlueprintSignals, uiSkeleton } from './ui.js';

const thesis = { lines: [{ segments: [{ text: 'тест' }], plate: 'none' }], align: 'center', plate: 'none' };
const block: TreeNode = card([text('блок', 'body')], { fill: 'surface' });

function plan(overrides: Partial<FramePlan> = {}): FramePlan {
  return framePlanSchema.parse({
    id: 'demo',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'main',
          share: 1,
          flow: 'row',
          items: [
            { id: 'panel', type: 'block', kind: 'panel', intent: 'карточка', share: 1.4 },
            { id: 'list', type: 'block', kind: 'list', count: 3, intent: 'список', share: 0.6 },
          ],
        },
      ],
    },
    footer: { items: [{ id: 'obj', type: 'block', kind: 'anchor', count: 1, intent: 'объект', align: 'start' }] },
    ...overrides,
  });
}

function orbitPlan(): FramePlan {
  return framePlanSchema.parse({
    id: 'orbit',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'thesis', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'ring',
          share: 1,
          items: [{ id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'шесть спутников' }],
        },
      ],
    },
    footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: '4 звонка' }] },
  });
}

const orbitSlots = {
  center: { value: '4', label: 'звонка' },
  items: [
    { title: 'Банк', note: 'кредит' },
    { title: 'Салон', note: 'окна' },
    { title: 'Клиника', note: 'услуги' },
    { title: 'Банкомат', note: 'комиссия' },
    { title: 'Оператор', note: 'тариф' },
    { title: 'Курьер', note: 'заказ' },
  ],
};

describe('free frame plan assembly', () => {
  it('merges blocks by item id, compiles deterministically and keeps the 3/10/3 skeleton', () => {
    const resolved = assembleFramePlan(plan(), { blocks: { panel: block, list: block, obj: block }, relations: {} });
    const compiled = compileBeat(resolved);
    const root = compiled.tree;

    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(treeNodeSchema.safeParse(compiled.tree).success).toBe(true);
    expect(JSON.stringify(compileBeat(resolved).tree)).toBe(JSON.stringify(compiled.tree));
    expect(frameSignature(plan())).toBe(compiled.signature);
    if (root.type !== 'stack') throw new Error('root is not a stack');
    expect(root.children).toHaveLength(5);
    expect(root.children.map((child) => (child.type === 'stack' ? child.share : undefined))).toHaveLength(5);
    const body = root.children[2];
    if (body?.type !== 'stack') throw new Error('body is not a stack');
    const shelf = body.children[0];
    expect(shelf?.type === 'stack' ? shelf.paddingX : undefined).toBe(32);
  });

  it('keeps both item shares in a row shelf', () => {
    const resolved = assembleFramePlan(plan(), { blocks: { panel: block, list: block, obj: block }, relations: {} });
    const root = compileBeat(resolved).tree;
    if (root.type !== 'stack') throw new Error('root is not a stack');
    const body = root.children[2];
    if (body?.type !== 'stack') throw new Error('body is not a stack');
    const shelf = body.children[0];
    if (shelf?.type !== 'stack') throw new Error('shelf is not a stack');
    const row = shelf.children[0];
    if (row?.type !== 'row') throw new Error('shelf content is not a row');
    expect(row.children.map((child) => (child.type === 'stack' ? child.share : undefined))).toEqual([1.4, 0.6]);
    expect(row.children.every((child) => child.type === 'stack' && child.width === undefined)).toBe(true);
  });

  it('fails loudly on missing, extra or invalid content', () => {
    expect(() => assembleFramePlan(plan(), { blocks: { panel: block, list: block }, relations: {} })).toThrow(
      BeatAssemblyError,
    );
    expect(() =>
      assembleFramePlan(plan(), { blocks: { panel: block, list: block, obj: block, extra: block }, relations: {} }),
    ).toThrow(BeatAssemblyError);
    expect(() =>
      assembleFramePlan(orbitPlan(), { blocks: {}, relations: { orbit: { center: { value: '1', label: 'x' }, items: [] } } }),
    ).toThrow(BeatAssemblyError);
  });

  it('builds relation fragments (orbit) with a contract check', () => {
    const resolved = assembleFramePlan(orbitPlan(), { blocks: {}, relations: { orbit: orbitSlots } });
    const compiled = compileBeat(resolved);

    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(treeNodeSchema.safeParse(compiled.tree).success).toBe(true);
    expect(JSON.stringify(compiled.tree)).toContain('"role":"value"');
  });

  it('supports left/right anchor in the footer and differs by signature', () => {
    const left = assembleFramePlan(plan(), { blocks: { panel: block, list: block, obj: block }, relations: {} });
    const right = assembleFramePlan(
      plan({
        footer: {
          flow: 'stack',
          items: [{ id: 'obj', type: 'block', kind: 'anchor', count: 1, intent: 'объект', align: 'end' }],
        },
      }),
      { blocks: { panel: block, list: block, obj: block }, relations: {} },
    );

    expect(macroSignature(left)).not.toBe(macroSignature(right));
    expect(JSON.stringify(compileBeat(right).tree)).toContain('"align":"end"');
  });

  it('normalizes body shares and requires a footer', () => {
    const heavy = framePlanSchema.parse({
      ...plan(),
      body: {
        shelves: [
          { id: 'a', share: 3, flow: 'stack', items: [{ id: 'panel', type: 'block', kind: 'panel', intent: 'x' }] },
          { id: 'b', share: 1, flow: 'stack', items: [{ id: 'list', type: 'block', kind: 'list', intent: 'y' }] },
        ],
      },
    });
    const normalized = normalizeFramePlan(heavy);

    expect(normalized.repairs).toHaveLength(1);
    expect(normalized.plan.body.shelves[0]?.share).toBeCloseTo(0.75);
    expect(checkFramePlan(plan({ footer: { flow: 'stack', items: [] } })).map((issue) => issue.rule)).toContain('footer');
  });

  it('accepts 2–5 cards in the plan contract', () => {
    const parsed = framePlanSchema.safeParse({
      ...plan(),
      body: {
        shelves: [
          {
            id: 'main',
            share: 1,
            items: [{ id: 'cards', type: 'block', kind: 'cards', intent: 'пять карточек', count: 5 }],
          },
        ],
      },
    });

    expect(parsed.success).toBe(true);
    expect(detailerFillSchema.parse({ blocks: {} }).relations).toEqual({});
  });

  it('compiles text footer roles with accent segments and exposes a footer family', () => {
    const textPlan = framePlanSchema.parse({
      ...plan(),
      footer: {
        items: [
          {
            id: 'tail',
            type: 'text',
            role: 'voiceover-tail',
            lines: [
              {
                segments: [{ text: 'ошибку ' }, { text: 'проверяют', accent: true }, { text: ' трассом' }],
                plate: 'none',
              },
            ],
          },
        ],
      },
    });
    const resolved = assembleFramePlan(textPlan, { blocks: { panel: block, list: block }, relations: {} });
    const compiled = compileBeat(resolved);

    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(treeNodeSchema.safeParse(compiled.tree).success).toBe(true);
    expect(JSON.stringify(compiled.tree)).toContain('"color":"accent"');
    expect(footerFamily(textPlan)).toBe('text:voiceover-tail');
  });

  it('classifies structure, not labels: explainer / relation-template / visual-helper', () => {
    const free = framePlanSchema.parse({
      ...plan(),
      category: 'explainer',
      body: {
        shelves: [
          {
            id: 'main',
            share: 1,
            items: [
              {
                id: 'composite',
                type: 'composite',
                intent: 'схема',
                blueprint: { type: 'card', children: [{ type: 'text', value: 'схема', token: 'card' }] },
              },
            ],
          },
        ],
      },
      footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'итог' }] },
    });
    expect(actualCategory(free)).toBe('explainer');
    expect(checkFramePlan(free).filter((issue) => issue.level === 'error')).toEqual([]);

    const hero = framePlanSchema.parse({
      ...orbitPlan(),
      category: 'relation-template',
    });
    expect(heroRelation(hero)?.id).toBe('orbit');
    expect(actualCategory(hero)).toBe('relation-template');
    expect(checkFramePlan(hero).filter((issue) => issue.level === 'error')).toEqual([]);

    const half = framePlanSchema.parse({
      ...plan(),
      category: 'relation-template',
      body: {
        shelves: [
          { id: 'rel', share: 0.5, items: [{ id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'круг' }] },
          { id: 'txt', share: 0.5, items: [{ id: 'note', type: 'text', role: 'note', lines: [{ segments: [{ text: 'подпись' }] }] }] },
        ],
      },
      footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'итог' }] },
    });
    expect(heroRelation(half)?.id).toBe('orbit');
    expect(actualCategory(half)).toBe('relation-template');
    expect(checkFramePlan(half).filter((issue) => issue.level === 'error')).toEqual([]);

    const small = framePlanSchema.parse({
      ...half,
      body: {
        shelves: [
          { id: 'rel', share: 0.4, items: [{ id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'круг' }] },
          { id: 'txt', share: 0.6, items: [{ id: 'note', type: 'text', role: 'note', lines: [{ segments: [{ text: 'подпись' }] }] }] },
        ],
      },
    });
    expect(heroRelation(small)).toBeUndefined();
    expect(actualCategory(small)).toBe('explainer');
    expect(checkFramePlan(small).some((issue) => issue.rule === 'category:relation-template' && issue.level === 'error')).toBe(true);
  });

  it('rejects a declared category that contradicts the actual structure', () => {
    const mislabeled = framePlanSchema.parse({
      ...orbitPlan(),
      category: 'explainer',
    });
    const issues = checkFramePlan(mislabeled);
    expect(issues.some((issue) => issue.rule === 'category:explainer' && issue.message.includes('relation-template'))).toBe(true);
    const blocksOnly = checkFramePlan(plan({ category: 'explainer' }));
    expect(blocksOnly.some((issue) => issue.rule === 'category:explainer' && issue.message.includes('нет структурной категории'))).toBe(true);
  });

  it('accepts recognizable UI blueprints and rejects a generic composite card', () => {
    const receipt = {
      type: 'card' as const,
      fill: 'surface' as const,
      border: true,
      padding: 24,
      gap: 12,
      children: [
        { type: 'row' as const, justify: 'between' as const, children: [
          { type: 'text' as const, value: 'заказ', token: 'caption' as const },
          { type: 'text' as const, value: '№ 42', token: 'caption' as const },
        ] },
        { type: 'line' as const },
        { type: 'row' as const, justify: 'between' as const, children: [
          { type: 'text' as const, value: 'доставка', token: 'body' as const },
          { type: 'text' as const, value: '299 ₽', token: 'body' as const },
        ] },
        { type: 'row' as const, justify: 'between' as const, children: [
          { type: 'text' as const, value: 'итог', token: 'card' as const },
          { type: 'text' as const, value: '398 ₽', token: 'card' as const },
        ] },
      ],
    };
    const chat = {
      type: 'stack' as const,
      gap: 12,
      children: [
        { type: 'row' as const, justify: 'start' as const, gap: 8, children: [
          { type: 'card' as const, fill: 'background' as const, children: [{ type: 'text' as const, value: 'А', token: 'caption' as const }] },
          { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'Привет', token: 'body' as const }] },
        ] },
        { type: 'row' as const, justify: 'end' as const, children: [
          { type: 'card' as const, fill: 'accent' as const, children: [{ type: 'text' as const, value: 'На связи', token: 'body' as const }] },
        ] },
      ],
    };
    const notification = {
      type: 'card' as const,
      fill: 'surface' as const,
      border: true,
      padding: 24,
      gap: 12,
      children: [
        { type: 'row' as const, align: 'center' as const, gap: 12, children: [
          { type: 'icon' as const, name: 'bell', size: 48 },
          { type: 'stack' as const, gap: 4, children: [
            { type: 'text' as const, value: 'Скидка 50%', token: 'card' as const },
            { type: 'text' as const, value: 'только сегодня', token: 'body' as const },
          ] },
        ] },
        { type: 'row' as const, justify: 'between' as const, children: [
          { type: 'text' as const, value: 'сейчас', token: 'caption' as const },
          { type: 'badge' as const, value: 'открыть' },
        ] },
      ],
    };
    const holdout = {
      type: 'stack' as const,
      gap: 12,
      children: [
        { type: 'row' as const, justify: 'between' as const, children: [
          { type: 'text' as const, value: 'Запись', token: 'card' as const },
          { type: 'badge' as const, value: 'март' },
        ] },
        { type: 'grid' as const, columns: 2, gap: 12, children: [
          { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'пн 10:00', token: 'body' as const }] },
          { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'вт 12:30', token: 'body' as const }] },
          { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'ср 15:00', token: 'body' as const }] },
          { type: 'card' as const, fill: 'surface' as const, children: [{ type: 'text' as const, value: 'чт 18:15', token: 'body' as const }] },
        ] },
      ],
    };
    for (const blueprint of [receipt, chat, notification, holdout]) {
      expect(uiBlueprintIssues(blueprint), JSON.stringify(uiBlueprintSignals(blueprint))).toEqual([]);
    }
    const generic = {
      type: 'card' as const,
      fill: 'surface' as const,
      padding: 24,
      children: [
        { type: 'text' as const, value: 'чек', token: 'headline' as const },
        { type: 'row' as const, children: [
          { type: 'badge' as const, value: 'оплачено' },
          { type: 'text' as const, value: 'сегодня', token: 'caption' as const },
        ] },
      ],
    };
    expect(uiBlueprintIssues(generic).length).toBeGreaterThan(0);

    const uiPlan = framePlanSchema.parse({
      ...plan(),
      id: 'ui-holdout',
      category: 'visual-helper',
      body: {
        shelves: [
          {
            id: 'main',
            share: 1,
            items: [{ id: 'helper', type: 'ui', artifact: 'календарь записи', intent: 'выбрать слот', blueprint: holdout }],
          },
        ],
      },
      footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'запись' }] },
    });
    const uiItem = planUiItem(uiPlan);
    expect(uiItem?.artifact).toBe('календарь записи');
    expect(uiSkeleton(uiItem!)).toContain('stack[');
    expect(actualCategory(uiPlan)).toBe('visual-helper');
    expect(checkFramePlan(uiPlan).filter((issue) => issue.level === 'error')).toEqual([]);
    const compiled = compileBeat(assembleFramePlan(uiPlan, { blocks: {}, relations: {} }));
    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(compiled.signature).toContain('ui:');
    expect(frameSignature(uiPlan)).toBe(compiled.signature);
    expect(
      checkFramePlan(
        framePlanSchema.parse({
          ...uiPlan,
          category: 'explainer',
        }),
      ).some((issue) => issue.rule === 'category:explainer' && issue.message.includes('visual-helper')),
    ).toBe(true);
  });

  it('compiles a composite item from existing primitives without detailer fill', () => {
    const compositePlan = framePlanSchema.parse({
      id: 'composite',
      themeId: 'studio-dark',
      thesis,
      header: { items: [{ id: 'thesis', type: 'thesis' }] },
      body: {
        shelves: [
          {
            id: 'main',
            share: 1,
            items: [
              {
                id: 'branch',
                type: 'composite',
                intent: 'ветвление',
                blueprint: {
                  type: 'card',
                  fill: 'surface',
                  border: true,
                  padding: 24,
                  gap: 12,
                  children: [
                    { type: 'text', value: 'граф ветвлений', token: 'caption', color: 'muted' },
                    {
                      type: 'row',
                      gap: 8,
                      align: 'center',
                      children: [
                        { type: 'badge', value: 'проверка', tone: 'accent' },
                        { type: 'text', value: '→', token: 'headline' },
                        { type: 'badge', value: 'ветка А' },
                      ],
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
      footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'факт' }] },
    });
    const resolved = assembleFramePlan(compositePlan, { blocks: {}, relations: {} });
    const compiled = compileBeat(resolved);

    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(treeNodeSchema.safeParse(compiled.tree).success).toBe(true);
    expect( compiled.signature).toContain('composite:card[');
  });

  it('accepts a safe emoji placed in the icon name field of a blueprint', () => {
    const emojiPlan = framePlanSchema.parse({
      id: 'emoji',
      category: 'explainer',
      themeId: 'studio-dark',
      thesis,
      header: { items: [{ id: 'thesis', type: 'thesis' }] },
      body: {
        shelves: [
          {
            id: 'main',
            share: 1,
            items: [
              {
                id: 'comp',
                type: 'composite',
                intent: 'поиск',
                blueprint: {
                  type: 'card',
                  children: [{ type: 'icon', name: '🔍', size: 120 }],
                },
              },
            ],
          },
        ],
      },
      footer: { items: [{ id: 'pill', type: 'decor', shape: 'pill', text: 'факт' }] },
    });
    const compiled = compileBeat(assembleFramePlan(emojiPlan, { blocks: {}, relations: {} }));
    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(JSON.stringify(compiled.tree)).toContain('🔍');
  });
});

describe('series brief validation', () => {
  const topic = topicBriefSchema.parse({
    id: 'topic',
    title: 'Тема',
    facts: ['один', 'два', 'три', 'четыре'],
    beatsCount: 3,
  });

  it('reports wrong id, count, slug and repeated facts', () => {
    const brief = seriesBriefSchema.parse({
      id: 'other',
      title: 'Серия',
      beats: [
        { id: 'Bad Slug', thesis: 'Тезис', object: 'объект', facts: ['один', 'два'] },
        { id: 'second', thesis: 'Тезис', object: 'объект', facts: ['один'] },
        { id: 'third', thesis: 'Тезис', object: 'объект', facts: ['три'] },
        { id: 'second', thesis: 'Тезис', object: 'объект', facts: ['четыре'] },
      ],
    });
    const issues = validateSeriesBrief(topic, brief);

    expect(issues.some((issue) => issue.includes('series id'))).toBe(true);
    expect(issues.some((issue) => issue.includes('expected exactly 3 beats'))).toBe(true);
    expect(issues.some((issue) => issue.includes('latin slug'))).toBe(true);
    expect(issues.some((issue) => issue.includes('fact repeated'))).toBe(true);
    expect(issues.some((issue) => issue.includes('duplicate beat id'))).toBe(true);
  });
});

describe('free plan core boundary', () => {
  it('never imports archetype fixtures into scene-kit or pipeline', async () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const uiDemo = path.resolve(here, '../..');
    const dirs = [path.join(uiDemo, 'scene-kit/beats'), path.join(uiDemo, 'pipeline')];
    for (const dir of dirs) {
      for (const name of await readdir(dir)) {
        if (!name.endsWith('.ts') || name.endsWith('.spec.ts')) continue;
        const source = await readFile(path.join(dir, name), 'utf8');
        expect(source, name).not.toMatch(/from\s+['"][^'"]*archetype/i);
        expect(source, name).not.toMatch(/import\(['"][^'"]*archetype/i);
      }
    }
  });
});
