import { describe, expect, it } from 'vitest';
import type { ComparisonSlots } from '../scene-kit/relations/comparison.js';
import {
  COMPARISON_CONTENT_FIXTURES,
  contentCandidates,
  contentIssues,
  contentPrompt,
  fixtureNumbers,
  lostNumbers,
  numbersIn,
  summarizeContent,
  type ContentSample,
} from './comparison-content.js';
import { buildFrame, comparisonKey } from './comparison-experiment.js';

const laptops = COMPARISON_CONTENT_FIXTURES.find((fixture) => fixture.id === 'laptops');
const trips = COMPARISON_CONTENT_FIXTURES.find((fixture) => fixture.id === 'trips');

const validLaptops: ComparisonSlots = {
  title: 'Ноутбуки',
  objects: [
    { id: 'air', label: 'Air' },
    { id: 'pro', label: 'Pro' },
    { id: 'studio', label: 'Studio' },
  ],
  criteria: [
    { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
    { id: 'weight', label: 'Вес', kind: 'quantitative', unit: 'кг', direction: 'lower' },
  ],
  cells: [
    { objectId: 'air', criterionId: 'price', value: 89990 },
    { objectId: 'pro', criterionId: 'price', value: 149990 },
    { objectId: 'studio', criterionId: 'price', value: 219990 },
    { objectId: 'air', criterionId: 'weight', value: 1.24 },
    { objectId: 'pro', criterionId: 'weight', value: 1.61 },
    { objectId: 'studio', criterionId: 'weight', value: 2.15 },
  ],
  reference: [
    { criterionId: 'price', objectId: 'air' },
    { criterionId: 'weight', objectId: 'air' },
  ],
};

describe('comparison content fixtures', () => {
  it('ships three themes with six to eight prose facts', () => {
    expect(COMPARISON_CONTENT_FIXTURES.map((fixture) => fixture.id)).toEqual([
      'laptops',
      'trips',
      'courses',
    ]);

    for (const fixture of COMPARISON_CONTENT_FIXTURES) {
      expect(fixture.facts.length).toBeGreaterThanOrEqual(6);
      expect(fixture.facts.length).toBeLessThanOrEqual(8);
      expect(fixture.objects.length).toBeGreaterThanOrEqual(2);
      expect(fixture.objects.length).toBeLessThanOrEqual(4);
    }
  });

  it('keeps every expected object inside the facts', () => {
    for (const fixture of COMPARISON_CONTENT_FIXTURES) {
      const facts = fixture.facts.join(' ').toLowerCase();
      for (const object of fixture.objects) {
        expect(facts).toContain(object.toLowerCase());
      }
    }
  });

  it('reads thousands, decimals, commas and typographic minus', () => {
    expect(numbersIn('24 000 ₽, 3.5 часа, 1,24 кг, −2 °C')).toEqual([24000, 3.5, 1.24, -2]);
  });

  it('pins the number set of each theme', () => {
    const pinned = Object.fromEntries(
      COMPARISON_CONTENT_FIXTURES.map((fixture) => [fixture.id, fixtureNumbers(fixture)]),
    );

    expect(pinned).toEqual({
      laptops: [89990, 149990, 219990, 1.24, 1.61, 2.15, 18, 14, 11, 13, 16, 2, 1],
      trips: [24000, 18500, 15900, 3.5, 3, 2.5, 9, 7, -2, 2000],
      courses: [6900, 14500, 9800, 6, 1, 4, 24, 16, 8, 2, 60, 45, 12, 2027, 5, 19],
    });
  });

  it('states the selection rules in the prompt', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    const prompt = contentPrompt(laptops);
    expect(prompt.system).toContain('2–4 объекта');
    expect(prompt.system).toContain('1–4 критерия');
    expect(prompt.system).toContain('reference');
    expect(prompt.system).toContain(laptops.topic);
    expect(prompt.system).toContain(laptops.facts[0]);
  });
});

describe('comparison content validation', () => {
  it('accepts a content selection built from the facts', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    expect(contentIssues(validLaptops, laptops).issues).toEqual([]);
    expect(contentIssues(validLaptops, laptops).slots).toEqual(validLaptops);
  });

  it('rejects an invented number with its path', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    const broken: ComparisonSlots = {
      ...validLaptops,
      cells: validLaptops.cells.map((cell) =>
        cell.criterionId === 'price' && cell.objectId === 'air' ? { ...cell, value: 99999 } : cell,
      ),
    };
    const issues = contentIssues(broken, laptops).issues;

    expect(issues).toContainEqual({
      code: 'invented-number',
      message: 'air/price: 99999 is not in the facts',
    });
  });

  it('accepts a multiword label whose words both appear in the facts', () => {
    const courses = COMPARISON_CONTENT_FIXTURES.find((fixture) => fixture.id === 'courses');
    expect(courses).toBeDefined();
    if (courses === undefined) return;

    const slots: ComparisonSlots = {
      title: 'Курсы',
      objects: [
        { id: 'group', label: 'Группа' },
        { id: 'solo', label: 'Индивидуальный формат' },
      ],
      criteria: [
        { id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' },
      ],
      cells: [
        { objectId: 'group', criterionId: 'price', value: 6900 },
        { objectId: 'solo', criterionId: 'price', value: 14500 },
      ],
      reference: [{ criterionId: 'price', objectId: 'group' }],
    };

    expect(contentIssues(slots, courses).issues).toEqual([]);
  });

  it('rejects an object that is not in the facts', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    const broken: ComparisonSlots = {
      ...validLaptops,
      objects: [
        ...validLaptops.objects.slice(0, 2),
        { id: 'studio', label: 'Dell' },
      ],
    };
    const issues = contentIssues(broken, laptops).issues;

    expect(issues.some((issue) => issue.code === 'unknown-object')).toBe(true);
  });

  it('requires a reference for every quantitative criterion', () => {
    expect(trips).toBeDefined();
    if (trips === undefined) return;

    const slots: ComparisonSlots = {
      title: 'Поездки',
      objects: [
        { id: 'ist', label: 'Стамбул' },
        { id: 'tbilisi', label: 'Тбилиси' },
      ],
      criteria: [{ id: 'price', label: 'Цена', kind: 'quantitative', unit: '₽', direction: 'lower' }],
      cells: [
        { objectId: 'ist', criterionId: 'price', value: 24000 },
        { objectId: 'tbilisi', criterionId: 'price', value: 18500 },
      ],
    };
    const issues = contentIssues(slots, trips).issues;

    expect(issues).toContainEqual({
      code: 'missing-reference',
      message: 'quantitative criterion price has no reference',
    });
  });

  it('reports schema issues instead of throwing', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    const parsed = contentIssues({ objects: [] }, laptops);
    expect(parsed.slots).toBeNull();
    expect(parsed.issues.every((issue) => issue.code === 'schema')).toBe(true);
  });

  it('lists numbers the model left unused', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    expect(lostNumbers(laptops, validLaptops)).toEqual([18, 14, 11, 13, 16, 2, 1]);
  });
});

describe('comparison content frames', () => {
  it('picks a clean default composition without the model', () => {
    expect(laptops).toBeDefined();
    if (laptops === undefined) return;

    const candidates = contentCandidates(validLaptops);
    const first = candidates[0];
    expect(first).toBeDefined();
    if (first === undefined) return;

    expect(comparisonKey(first)).toBe('tradeoff/objects-rows/text//price/weight/none');
    expect(buildFrame(first, validLaptops).issues).toEqual([]);
  });

  it('summarizes valid, invalid and retried samples', () => {
    const samples: ContentSample[] = [
      {
        fixture: 'laptops',
        slots: validLaptops,
        valid: true,
        issues: [],
        rejections: ['missing-reference: quantitative criterion price has no reference'],
        retries: 1,
      },
      {
        fixture: 'trips',
        slots: null,
        valid: false,
        issues: ['invented-number'],
        rejections: ['invented-number: ist/price: 1 is not in the facts'],
        retries: 1,
      },
    ];

    expect(summarizeContent(samples, 0.002, false)).toEqual({
      runs: 2,
      valid: 1,
      invalid: 1,
      retries: 2,
      costUsd: 0.002,
      budgetExceeded: false,
    });
  });
});
