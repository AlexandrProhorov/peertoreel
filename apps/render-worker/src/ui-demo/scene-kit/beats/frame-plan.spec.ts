import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { framePlanSchema, seriesBriefSchema, topicBriefSchema, type FramePlan } from '@peertoreel/contracts';
import { card, text } from '../frames/blocks.js';
import { treeIssues, treeNodeSchema, type TreeNode } from '../tree/schema.js';
import {
  BeatAssemblyError,
  assembleFramePlan,
  checkFramePlan,
  detailerFillSchema,
  normalizeFramePlan,
} from './architect.js';
import { compileBeat, frameSignature, macroSignature } from './compile.js';
import { validateSeriesBrief } from './series.js';

const thesis = { lines: [{ segments: [{ text: 'тест' }], plate: 'none' }], align: 'center', plate: 'none' };
const block: TreeNode = card([text('блок', 'body')], { fill: 'surface' });

function plan(overrides: Partial<FramePlan> = {}): FramePlan {
  return framePlanSchema.parse({
    id: 'demo',
    themeId: 'studio-dark',
    thesis,
    shelves: [
      { id: 'title', share: 0.2, items: [{ id: 'thesis', type: 'thesis' }] },
      {
        id: 'body',
        share: 0.5,
        flow: 'row',
        items: [
          { id: 'panel', type: 'block', kind: 'panel', intent: 'карточка', share: 1.4 },
          { id: 'obj', type: 'block', kind: 'anchor', count: 1, intent: 'объект слева', share: 0.6, align: 'start' },
        ],
      },
      { id: 'air', share: 0.3, items: [] },
    ],
    ...overrides,
  });
}

function orbitPlan(themeId: FramePlan['themeId'] = 'studio-dark'): FramePlan {
  return framePlanSchema.parse({
    id: 'orbit',
    themeId,
    thesis,
    shelves: [
      { id: 'title', share: 0.2, items: [{ id: 'thesis', type: 'thesis' }, { id: 'rule', type: 'decor', shape: 'rule' }] },
      {
        id: 'ring',
        share: 0.8,
        items: [{ id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'четыре спутника' }],
      },
    ],
  });
}

const orbitSlots = {
  center: { value: '4', label: 'звонка' },
  items: [
    { title: 'Банк', note: 'кредит' },
    { title: 'Салон', note: 'окна' },
    { title: 'Клиника', note: 'услуги' },
  ],
};

describe('free frame plan assembly', () => {
  it('merges blocks by item id and compiles a deterministic tree', () => {
    const resolved = assembleFramePlan(plan(), { blocks: { panel: block, obj: block }, relations: {} });
    const compiled = compileBeat(resolved);

    expect(treeIssues(compiled.tree)).toEqual([]);
    expect(treeNodeSchema.safeParse(compiled.tree).success).toBe(true);
    expect(JSON.stringify(compileBeat(resolved).tree)).toBe(JSON.stringify(compiled.tree));
    expect(compiled.shelves.map((shelf) => shelf.id)).toEqual(['title', 'body', 'air']);
    expect(frameSignature(plan())).toBe(compiled.signature);
    const root = compiled.tree;
    if (root.type !== 'stack') throw new Error('root is not a stack');
    const body = root.children[1];
    expect(body?.type === 'stack' ? body.paddingX : undefined).toBe(32);
  });

  it('fails loudly on missing, extra or invalid content', () => {
    expect(() => assembleFramePlan(plan(), { blocks: { panel: block }, relations: {} })).toThrow(
      BeatAssemblyError,
    );
    expect(() =>
      assembleFramePlan(plan(), { blocks: { panel: block, obj: block, extra: block }, relations: {} }),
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

  it('supports a left, right or centre anchor and arbitrary shelf order', () => {
    const left = assembleFramePlan(plan(), { blocks: { panel: block, obj: block }, relations: {} });
    const right = assembleFramePlan(
      plan({
        shelves: [
          { id: 'title', share: 0.2, flow: 'stack', items: [{ id: 'thesis', type: 'thesis' }] },
          {
            id: 'body',
            share: 0.5,
            flow: 'row',
            items: [
              { id: 'obj', type: 'block', kind: 'anchor', count: 1, intent: 'объект справа', share: 0.6, align: 'end' },
              { id: 'panel', type: 'block', kind: 'panel', intent: 'карточка', share: 1.4 },
            ],
          },
          { id: 'air', share: 0.3, flow: 'stack', items: [] },
        ],
      }),
      { blocks: { panel: block, obj: block }, relations: {} },
    );

    expect(macroSignature(left)).not.toBe(macroSignature(right));
    expect(JSON.stringify(compileBeat(right).tree)).toContain('"align":"end"');
  });

  it('normalizes shelf shares and warns about degenerate composition', () => {
    const heavy = framePlanSchema.parse({
      ...plan(),
      shelves: [
        { id: 'title', share: 2, flow: 'stack', items: [{ id: 'thesis', type: 'thesis' }] },
        { id: 'body', share: 6, flow: 'stack', items: [{ id: 'panel', type: 'block', kind: 'panel', intent: 'x' }] },
      ],
    });
    const normalized = normalizeFramePlan(heavy);

    expect(normalized.repairs).toHaveLength(1);
    expect(normalized.plan.shelves[0]?.share).toBeCloseTo(0.25);
    expect(checkFramePlan(heavy).map((issue) => issue.rule)).toContain('air');
  });

  it('accepts decor and 2–5 cards in the plan contract', () => {
    const parsed = framePlanSchema.safeParse({
      id: 'cards',
      themeId: 'studio-light',
      thesis,
      shelves: [
        { id: 'title', share: 0.2, items: [{ id: 'thesis', type: 'thesis' }] },
        {
          id: 'body',
          share: 0.8,
          items: [
            { id: 'cards', type: 'block', kind: 'cards', intent: 'пять карточек', count: 5 },
            { id: 'pill', type: 'decor', shape: 'pill', text: 'new' },
          ],
        },
      ],
    });

    expect(parsed.success).toBe(true);
    expect(detailerFillSchema.parse({ blocks: {} }).relations).toEqual({});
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
