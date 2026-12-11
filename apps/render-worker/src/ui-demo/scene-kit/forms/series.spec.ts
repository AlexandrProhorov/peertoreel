import { describe, expect, it } from 'vitest';
import type { FrameSpec } from './frame-spec.js';
import type { FrameZone } from '../tree/zones.js';
import { adjacentRepeats, frameSpot, orderSeries } from './series.js';

const spec = (mode: 'full' | 'portal', zone?: FrameZone, caption?: FrameZone): FrameSpec => ({
  composition: {
    entry: 'card',
    orientation: 'vertical',
    connection: 'divider',
    distribution: 'start',
  },
  placement: {
    form: { mode, ...(zone === undefined ? {} : { zone }) },
    ...(caption === undefined ? {} : { caption: { zone: caption } }),
  },
});

const spotOf = (value: FrameSpec): string => frameSpot(value);

describe('series ordering', () => {
  it('labels a spot by mode and cells', () => {
    expect(frameSpot(spec('portal', 'middle-center', 'bottom-center'))).toBe(
      'portal/middle-center/bottom-center',
    );
    expect(frameSpot(spec('full'))).toBe('full//');
  });

  it('breaks adjacent repeats', () => {
    const ordered = orderSeries(
      [spec('full'), spec('full'), spec('portal', 'middle-center')],
      spotOf,
    );

    expect(ordered.map(spotOf)).toEqual(['full//', 'portal/middle-center/', 'full//']);
    expect(adjacentRepeats(ordered, spotOf)).toEqual([]);
  });

  it('keeps an order that is already clean', () => {
    const ordered = orderSeries(
      [spec('full'), spec('portal', 'top-start'), spec('full')],
      spotOf,
    );

    expect(ordered.map(spotOf)).toEqual(['full//', 'portal/top-start/', 'full//']);
  });

  it('reports a series that cannot be separated', () => {
    const items = [spec('full'), spec('full')];

    expect(adjacentRepeats(orderSeries(items, spotOf), spotOf)).toEqual(['full//']);
  });
});
