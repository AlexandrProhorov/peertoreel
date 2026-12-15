import { describe, expect, it } from 'vitest';
import {
  beatBriefSchema,
  criticSchema,
  framePlanSchema,
  seriesBriefSchema,
  thesisPlanSchema,
  topicBriefSchema,
} from './beat.js';

const thesis = { lines: [{ segments: [{ text: 'тест' }] }] };

describe('beat contracts', () => {
  it('gives topic briefs sane defaults and requires raw facts', () => {
    const parsed = topicBriefSchema.parse({ id: 't', title: 'Тема', facts: ['раз', 'два', 'три'] });

    expect(parsed.beatsCount).toBe(6);
    expect(parsed.must).toEqual([]);
    expect(topicBriefSchema.safeParse({ id: 't', title: 'Тема', facts: ['раз'] }).success).toBe(false);
  });

  it('limits a thesis line to 36 characters and fills plate defaults', () => {
    const parsed = thesisPlanSchema.parse({
      lines: [{ segments: [{ text: 'В' }, { text: 'Америке', accent: true }] }],
    });

    expect(parsed.align).toBe('center');
    expect(parsed.plate).toBe('none');
    expect(parsed.lines[0]?.plate).toBe('none');
    expect(
      thesisPlanSchema.safeParse({
        lines: [{ segments: [{ text: 'эта строка явно длиннее тридцати шести знаков!' }] }],
      }).success,
    ).toBe(false);
  });

  it('parses a series brief and validates beat facts', () => {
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

  const basePlan = {
    id: 'demo',
    themeId: 'studio-dark',
    thesis,
    header: { items: [{ id: 'title', type: 'thesis' }] },
    body: {
      shelves: [
        {
          id: 'main',
          share: 1,
          items: [{ id: 'cards', type: 'block', kind: 'cards', intent: 'две карточки', count: 2 }],
        },
      ],
    },
    footer: { items: [{ id: 'obj', type: 'block', kind: 'anchor', count: 1, intent: 'объект' }] },
  };

  it('accepts a free frame plan inside the 3/10/3 bands', () => {
    const plan = framePlanSchema.parse({
      ...basePlan,
      body: {
        shelves: [
          {
            id: 'main',
            share: 1.4,
            flow: 'row',
            items: [
              { id: 'panel', type: 'block', kind: 'panel', intent: 'карточка', share: 1.2 },
              { id: 'orbit', type: 'relation', relation: 'orbit', variant: 'ring', intent: 'три луча', share: 0.8 },
            ],
          },
        ],
      },
      footer: {
        flow: 'row',
        justify: 'between',
        items: [
          { id: 'obj', type: 'block', kind: 'anchor', count: 1, intent: 'объект слева' },
          { id: 'pill', type: 'decor', shape: 'pill', text: 'new' },
        ],
      },
    });

    expect(plan.body.shelves[0]?.flow).toBe('row');
    expect(plan.footer.items).toHaveLength(2);
  });

  it('rejects bad counts, repeated ids, missing thesis and misplaced bands', () => {
    const parse = (patch: Record<string, unknown>) => framePlanSchema.safeParse({ ...basePlan, ...patch });

    expect(
      parse({
        body: {
          shelves: [
            {
              id: 'main',
              share: 1,
              items: [{ id: 'b', type: 'block', kind: 'cards', intent: 'x', count: 6 }],
            },
          ],
        },
      }).success,
    ).toBe(false);
    expect(
      parse({
        body: {
          shelves: [
            {
              id: 'main',
              share: 1,
              items: [
                { id: 'cards', type: 'block', kind: 'panel', intent: 'x' },
                { id: 'cards', type: 'decor', shape: 'rule' },
              ],
            },
          ],
        },
      }).success,
    ).toBe(false);
    expect(
      parse({
        header: { items: [{ id: 'cards', type: 'block', kind: 'panel', intent: 'x' }] },
        body: { shelves: [{ id: 'main', share: 1, items: [] }] },
      }).success,
    ).toBe(false);
    expect(
      parse({
        header: { items: [] },
        body: { shelves: [{ id: 'main', share: 1, items: [{ id: 'title', type: 'thesis' }] }] },
      }).success,
    ).toBe(false);
  });

  it('requires issues when the critic asks for a revision', () => {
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
