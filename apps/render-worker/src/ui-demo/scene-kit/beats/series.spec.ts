import { describe, expect, it } from 'vitest';
import { seriesBriefSchema, topicBriefSchema } from '@peertoreel/contracts';
import { checkArchitectPlan, normalizeArchitectPlan } from './architect.js';
import { BEAT_ARCHETYPES, seriesArchetypeOrder } from './archetypes.js';
import {
  architectFillSchema,
  blockShelfIndices,
  composeArchitectPlan,
  criticSchema,
  SeriesAssemblyError,
  validateSeriesBrief,
} from './series.js';

function fillFor(archetype: (typeof BEAT_ARCHETYPES)[number]) {
  return architectFillSchema.parse({
    archetypeId: archetype.id,
    themeId: 'studio-dark',
    thesis: { lines: [{ segments: [{ text: 'тест' }], plate: 'none' }], align: 'center', plate: 'none' },
    intents: Object.fromEntries(blockShelfIndices(archetype).map((index) => [index, `блок ${index}`])),
  });
}

describe('archetype series order', () => {
  it('is deterministic for a seed and uses every archetype once in a nine-beat series', () => {
    const first = seriesArchetypeOrder(BEAT_ARCHETYPES.length, 7);
    const again = seriesArchetypeOrder(BEAT_ARCHETYPES.length, 7);
    const other = seriesArchetypeOrder(BEAT_ARCHETYPES.length, 11);

    expect(first).toEqual(again);
    expect(other).not.toEqual(first);
    expect(first).toHaveLength(BEAT_ARCHETYPES.length);
    expect(new Set(first).size).toBe(BEAT_ARCHETYPES.length);
  });

  it('never repeats an adjacent archetype, including across bag boundaries', () => {
    const order = seriesArchetypeOrder(18, 7);

    for (let index = 1; index < order.length; index += 1) {
      expect(order[index]).not.toBe(order[index - 1]);
    }
  });
});

describe('archetype skeletons', () => {
  it('all compose into a valid beat plan with no geometry errors', () => {
    for (const archetype of BEAT_ARCHETYPES) {
      const plan = composeArchitectPlan('demo', archetype, fillFor(archetype));
      const repaired = normalizeArchitectPlan(plan);
      const errors = checkArchitectPlan(repaired.plan).filter((issue) => issue.level === 'error');

      expect(errors, archetype.id).toEqual([]);
    }
  });

  it('rejects a missing or extra intent', () => {
    const archetype = BEAT_ARCHETYPES[0];
    if (archetype === undefined) throw new Error('no archetypes');
    const indices = blockShelfIndices(archetype);
    const fill = fillFor(archetype);
    const missing = { ...fill, intents: { ...fill.intents } };
    delete missing.intents[indices[0] ?? '0'];

    expect(() => composeArchitectPlan('demo', archetype, missing)).toThrow(SeriesAssemblyError);
    expect(() =>
      composeArchitectPlan('demo', archetype, { ...fill, intents: { ...fill.intents, '99': 'лишний' } }),
    ).toThrow(SeriesAssemblyError);
  });
});

describe('series brief validation', () => {
  const topic = topicBriefSchema.parse({
    id: 'topic',
    title: 'Тема',
    facts: ['один', 'два', 'три', 'четыре'],
    beatsCount: 3,
  });

  it('accepts a brief with the exact beat count, unique slugs and unique facts', () => {
    const brief = seriesBriefSchema.parse({
      id: 'topic',
      title: 'Серия',
      beats: [
        { id: 'first-beat', thesis: 'Тезис', object: 'объект', facts: ['один', 'два'] },
        { id: 'second-beat', thesis: 'Тезис', object: 'объект', facts: ['три'] },
        { id: 'third-beat', thesis: 'Тезис', object: 'объект', facts: ['четыре'] },
      ],
    });

    expect(validateSeriesBrief(topic, brief)).toEqual([]);
  });

  it('reports wrong id, wrong count, bad slug and repeated facts', () => {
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

describe('critic contract', () => {
  it('accepts an empty accept and requires issues for revise', () => {
    expect(criticSchema.safeParse({ verdict: 'accept', issues: [] }).success).toBe(true);
    expect(criticSchema.safeParse({ verdict: 'revise', issues: [] }).success).toBe(false);
    expect(
      criticSchema.safeParse({
        verdict: 'revise',
        issues: [{ beatId: 'b1', kind: 'fact', message: 'число не из фактов' }],
      }).success,
    ).toBe(true);
  });
});
