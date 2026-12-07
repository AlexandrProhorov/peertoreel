import { describe, expect, it } from 'vitest';
import type { AssemblySpec } from './assembly.js';
import { planAssembly } from './compile.js';
import type { MaterialSlots } from './material.js';
import { assignAssemblies, describeAssembly, measureSeries } from './series.js';
import { legalAssemblies, visualKey } from './variants.js';

const units = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    title: `Пункт ${String(index + 1)}`,
    note: `факт ${String(index + 1)}`,
    ...(index === 0 ? { meta: 'новое' } : {}),
  }));

const setSlots = (count = 4): MaterialSlots => ({ title: 'Набор', items: units(count) });
const sequenceSlots = (count = 4): MaterialSlots => ({ title: 'Порядок', items: units(count) });

const spec = (overrides: Partial<AssemblySpec> = {}): AssemblySpec => ({
  material: 'set',
  orientation: 'vertical',
  connection: 'divider',
  distribution: 'start',
  defaultForm: 'entry',
  focal: { index: 0, form: 'stat' },
  ...overrides,
});

describe('legal variants', () => {
  it('keeps only records the compiler accepts and one per visual key', () => {
    const slots = setSlots();
    const pool = legalAssemblies('set', slots);

    expect(pool.length).toBeGreaterThan(30);
    for (const candidate of pool) {
      expect(planAssembly(candidate, slots).issues, visualKey(candidate)).toEqual([]);
      expect(candidate.material).toBe('set');
    }
    expect(new Set(pool.map((candidate) => visualKey(candidate))).size).toBe(pool.length);
    expect(pool.some((candidate) => candidate.orientation === 'grid')).toBe(true);
    expect(
      pool
        .filter((candidate) => candidate.orientation === 'grid')
        .every((candidate) => candidate.columns === 2),
    ).toBe(true);
    expect(pool.some((candidate) => candidate.orientation === 'horizontal')).toBe(false);
  });

  it('keeps an ordered material on the vertical axis', () => {
    const pool = legalAssemblies('sequence', sequenceSlots());

    expect(pool.length).toBeGreaterThan(10);
    expect(pool.every((candidate) => candidate.orientation === 'vertical')).toBe(true);
    expect(pool.some((candidate) => candidate.numbered === true)).toBe(true);
  });

  it('is deterministic', () => {
    expect(legalAssemblies('set', setSlots())).toEqual(legalAssemblies('set', setSlots()));
  });
});

describe('visual key', () => {
  it('ignores distribution where it cannot move anything', () => {
    const start = spec({ distribution: 'start' });
    const between = spec({ distribution: 'between' });

    expect(visualKey(start)).toBe(visualKey(between));
  });

  it('keeps distribution on a horizontal composition', () => {
    const start = spec({ orientation: 'horizontal', connection: 'none', distribution: 'start' });
    const between = spec({ orientation: 'horizontal', connection: 'none', distribution: 'between' });

    expect(visualKey(start)).not.toBe(visualKey(between));
  });
});

describe('series rule', () => {
  const items = [
    { id: 'features', material: 'set' as const, slots: setSlots() },
    { id: 'billing', material: 'sequence' as const, slots: sequenceSlots() },
    { id: 'updates', material: 'set' as const, slots: setSlots() },
    { id: 'launch', material: 'sequence' as const, slots: sequenceSlots() },
    { id: 'devices', material: 'set' as const, slots: setSlots() },
    { id: 'refund', material: 'sequence' as const, slots: sequenceSlots() },
    { id: 'security', material: 'set' as const, slots: setSlots() },
    { id: 'onboarding', material: 'sequence' as const, slots: sequenceSlots() },
    { id: 'limits', material: 'set' as const, slots: setSlots() },
    { id: 'incident', material: 'sequence' as const, slots: sequenceSlots() },
  ];

  it('assigns one legal record per item without adjacent visual repeats', () => {
    const assignments = assignAssemblies(items, { seed: 2026 });
    const measured = measureSeries(
      assignments.map((assignment) => ({ spec: assignment.spec, count: 4 })),
    );

    expect(assignments).toHaveLength(10);
    expect(measured.adjacentVisualRepeats).toBe(0);
    expect(measured.maxInWindow).toBeLessThanOrEqual(2);
    expect(measured.perOrientation.grid).toBeGreaterThanOrEqual(3);
    expect(measured.maxOrientationInWindow).toBeLessThanOrEqual(3);
    for (const [index, assignment] of assignments.entries()) {
      const item = items[index];
      if (item === undefined) continue;
      expect(planAssembly(assignment.spec, item.slots).issues).toEqual([]);
    }
  });

  it('is deterministic for the same seed', () => {
    expect(assignAssemblies(items, { seed: 2026 })).toEqual(assignAssemblies(items, { seed: 2026 }));
  });
});

describe('series metrics', () => {
  it('counts repeats, uniqueness and distribution', () => {
    const first = spec({ connection: 'rail', defaultForm: 'row', focal: { index: 1, form: 'accent' } });
    const second = spec({ orientation: 'grid', connection: 'none', columns: 2 });

    const measured = measureSeries([
      { spec: first, count: 4 },
      { spec: first, count: 4 },
      { spec: second, count: 4 },
    ]);

    expect(measured.frames).toBe(3);
    expect(measured.uniqueAssemblies).toBe(2);
    expect(measured.uniqueVisual).toBe(2);
    expect(measured.adjacentVisualRepeats).toBe(1);
    expect(measured.perOrientation).toEqual({ vertical: 2, grid: 1 });
    expect(measured.perDefaultForm).toEqual({ row: 2, entry: 1 });
    expect(measured.maxInWindow).toBe(2);
    expect(measured.maxOrientationInWindow).toBe(2);
  });

  it('describes a record in words for the next prompt', () => {
    expect(describeAssembly(spec())).toContain('vertical');
    expect(describeAssembly(spec())).toContain('фокус stat на 1 элементе');
  });
});
