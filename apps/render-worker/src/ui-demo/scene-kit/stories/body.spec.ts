import { describe, expect, it } from 'vitest';
import { stack, text } from '../frames/blocks.js';
import { bodyLayoutFor, buildBody, stepDown, stepsFor } from './body.js';

const form = (value: string) => stack([text(value, 'body')], { gap: 16, width: 'fill' });

describe('body layout', () => {
  it('keeps one form on the whole body', () => {
    expect(bodyLayoutFor(1, 'vertical')).toEqual({ kind: 'single' });
    expect(bodyLayoutFor(0, 'vertical')).toEqual({ kind: 'single' });
  });

  it('splits two forms by the form axis', () => {
    expect(bodyLayoutFor(2, 'vertical')).toEqual({ kind: 'columns' });
    expect(bodyLayoutFor(2, 'horizontal')).toEqual({ kind: 'rows', count: 2 });
  });

  it('gives three forms three rows, not an empty quarter', () => {
    expect(bodyLayoutFor(3, 'vertical')).toEqual({ kind: 'rows', count: 3 });
    expect(bodyLayoutFor(3, 'horizontal')).toEqual({ kind: 'rows', count: 3 });
  });

  it('gives four forms a 2×2 grid', () => {
    expect(bodyLayoutFor(4, 'vertical')).toEqual({ kind: 'grid' });
  });

  it('charges one unit step for a half and two for a quarter', () => {
    expect(stepsFor({ kind: 'single' })).toBe(0);
    expect(stepsFor({ kind: 'columns' })).toBe(2);
    expect(stepsFor({ kind: 'rows', count: 2 })).toBe(1);
    expect(stepsFor({ kind: 'rows', count: 3 })).toBe(2);
    expect(stepsFor({ kind: 'grid' })).toBe(2);
  });

  it('never steps below compact', () => {
    expect(stepDown('xlarge', 1)).toBe('large');
    expect(stepDown('large', 2)).toBe('compact');
    expect(stepDown('compact', 3)).toBe('compact');
  });
});

describe('body build', () => {
  it('keeps the form natural for a single zone', () => {
    const only = form('a');
    const built = buildBody([only], { kind: 'single' });

    expect(built.type).toBe('stack');
    if (built.type !== 'stack') return;
    expect(built.shrink).toBe(0);
    expect(built.children[0]).toEqual(only.children[0]);
  });

  it('lays two columns out as equal zones', () => {
    const body = buildBody([form('a'), form('b')], { kind: 'columns' });

    expect(body.type).toBe('row');
    if (body.type !== 'row') return;

    expect(body.children).toHaveLength(2);
    for (const zone of body.children) {
      expect(zone.type).toBe('stack');
      if (zone.type !== 'stack') continue;
      expect(zone.grow).toBe(1);
      expect(zone.width).toBe('fill');
      expect(zone.children[0]?.type).toBe('stack');
    }
    expect(body.gap).toBe(16);
  });

  it('lays three rows out as equal zones', () => {
    const body = buildBody([form('a'), form('b'), form('c')], { kind: 'rows', count: 3 });

    expect(body.type).toBe('stack');
    if (body.type !== 'stack') return;

    expect(body.children).toHaveLength(3);
    expect(body.children.every((zone) => zone.type === 'stack' && zone.grow === 1)).toBe(true);
  });

  it('lays four forms out as a 2×2 grid', () => {
    const body = buildBody([form('a'), form('b'), form('c'), form('d')], { kind: 'grid' });

    expect(body.type).toBe('grid');
    if (body.type !== 'grid') return;

    expect(body.columns).toBe(2);
    expect(body.rows).toBe(2);
    expect(body.children).toHaveLength(4);
  });
});
