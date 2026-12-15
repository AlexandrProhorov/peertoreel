import { describe, expect, it } from 'vitest';
import { checkArchitectPlan, normalizeArchitectPlan } from './architect.js';
import { BEAT_ARCHETYPES, seriesArchetypeOptions } from './archetypes.js';
import {
  architectFillSchema,
  blockShelfIndices,
  composeArchitectPlan,
  criticSchema,
  SeriesAssemblyError,
} from './series.js';

function fillFor(archetype: (typeof BEAT_ARCHETYPES)[number]) {
  return architectFillSchema.parse({
    archetypeId: archetype.id,
    themeId: 'studio-dark',
    thesis: { lines: [{ segments: [{ text: 'тест' }], plate: 'none' }], align: 'center', plate: 'none' },
    intents: Object.fromEntries(blockShelfIndices(archetype).map((index) => [index, `блок ${index}`])),
  });
}

describe('archetype series options', () => {
  it('is deterministic for a seed and gives three options per beat', () => {
    const first = seriesArchetypeOptions(7, 7);
    const again = seriesArchetypeOptions(7, 7);
    const other = seriesArchetypeOptions(7, 11);

    expect(first).toEqual(again);
    expect(other).not.toEqual(first);
    expect(first).toHaveLength(7);
    for (const options of first) expect(options).toHaveLength(3);
  });

  it('never lets two adjacent beats share an option', () => {
    const options = seriesArchetypeOptions(9, 7);

    for (let index = 1; index < options.length; index += 1) {
      const previous = new Set(options[index - 1]);
      for (const id of options[index] ?? []) expect(previous.has(id)).toBe(false);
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
