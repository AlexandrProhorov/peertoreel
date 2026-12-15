import { describe, expect, it } from 'vitest';
import {
  architectFillSchema,
  architectPlanSchema,
  beatBriefSchema,
  criticSchema,
  seriesBriefSchema,
  thesisPlanSchema,
  topicBriefSchema,
} from './beat.js';

describe('beat contracts', () => {
  it('gives topic briefs sane defaults and requires raw facts', () => {
    const parsed = topicBriefSchema.parse({ id: 't', title: 'Тема', facts: ['раз', 'два', 'три'] });

    expect(parsed.beatsCount).toBe(6);
    expect(parsed.must).toEqual([]);
    expect(topicBriefSchema.safeParse({ id: 't', title: 'Тема', facts: ['раз'] }).success).toBe(false);
  });

  it('limits a thesis line to 28 characters and fills plate defaults', () => {
    const parsed = thesisPlanSchema.parse({
      lines: [{ segments: [{ text: 'В' }, { text: 'Америке', accent: true }] }],
    });

    expect(parsed.align).toBe('center');
    expect(parsed.plate).toBe('none');
    expect(parsed.lines[0]?.plate).toBe('none');
    expect(
      thesisPlanSchema.safeParse({ lines: [{ segments: [{ text: 'эта строка явно длиннее двадцати восьми' }] }] })
        .success,
    ).toBe(false);
  });

  it('parses a series brief and applies beat defaults', () => {
    const parsed = seriesBriefSchema.parse({
      id: 'series',
      title: 'Серия',
      beats: [
        { id: 'b1', thesis: 'Тезис', object: 'объект', facts: ['один', 'два'] },
        { id: 'b2', thesis: 'Тезис', object: 'объект', facts: ['три', 'четыре'] },
      ],
    });

    expect(parsed.beats).toHaveLength(2);
    expect(parsed.beats[0]?.must).toEqual([]);
    expect(beatBriefSchema.safeParse({ id: 'b', thesis: 't', object: 'o', facts: ['one'] }).success).toBe(true);
    expect(beatBriefSchema.safeParse({ id: 'b', thesis: 't', object: 'o', facts: [] }).success).toBe(false);
  });

  it('validates architect fills and plans', () => {
    const fill = architectFillSchema.parse({
      archetypeId: 'table',
      themeId: 'studio-dark',
      thesis: { lines: [{ segments: [{ text: 'тест' }] }] },
      intents: { '3': 'таблица' },
    });
    expect(fill.intents['3']).toBe('таблица');

    const plan = architectPlanSchema.parse({
      id: 'demo',
      themeId: 'studio-dark',
      thesis: { lines: [{ segments: [{ text: 'тест' }] }] },
      shelves: [
        { share: 0.2, role: 'air' },
        { share: 0.1, role: 'thesis' },
        { share: 0.2, role: 'air' },
        { share: 0.3, role: 'block', kind: 'panel', intent: 'карточка', align: 'stretch', paddingX: 32, paddingY: 0 },
        { share: 0.2, role: 'air' },
      ],
    });
    expect(plan.shelves).toHaveLength(5);
    expect(
      architectPlanSchema.safeParse({
        id: 'bad',
        themeId: 'studio-dark',
        thesis: { lines: [{ segments: [{ text: 'тест' }] }] },
        shelves: [
          { share: 0.5, role: 'thesis' },
          { share: 0.5, role: 'block', kind: 'panel', intent: 'x' },
        ],
      }).success,
    ).toBe(false);
  });

  it('requires issues for a revise critic verdict', () => {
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
