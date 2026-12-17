import { describe, expect, it } from 'vitest';
import { planPlotLabels, plotLabelAnchor, type PlotPointInFrame } from './plot-labels.js';

const INSET = 8;

const sides = (placements: ReturnType<typeof planPlotLabels>): string[] =>
  placements.map((entry) => entry.side);

describe('plot labels', () => {
  it('alternates sides for spread-out points', () => {
    const points: PlotPointInFrame[] = [
      { x: 20, y: 50 },
      { x: 60, y: 40 },
      { x: 80, y: 70 },
    ];

    expect(sides(planPlotLabels(points, INSET))).toEqual(['below', 'above', 'below']);
    expect(planPlotLabels(points, INSET).every((entry) => entry.lane === 0)).toBe(true);
  });

  it('keeps an edge point inside the frame', () => {
    const points: PlotPointInFrame[] = [
      { x: 50, y: 10 },
      { x: 50, y: 92 },
    ];

    expect(sides(planPlotLabels(points, INSET))).toEqual(['below', 'above']);
  });

  it('separates two close points', () => {
    const points: PlotPointInFrame[] = [
      { x: 40, y: 50 },
      { x: 44, y: 52 },
    ];

    expect(sides(planPlotLabels(points, INSET))).toEqual(['below', 'above']);
  });

  it('gives every point in a cluster its own spot', () => {
    const points: PlotPointInFrame[] = [
      { x: 40, y: 50 },
      { x: 42, y: 50 },
      { x: 44, y: 50 },
      { x: 46, y: 50 },
    ];
    const placements = planPlotLabels(points, INSET);
    const spots = placements.map((entry) => `${entry.side}:${String(entry.lane)}`);

    expect(new Set(spots).size).toBe(points.length);
  });

  it('is deterministic', () => {
    const points: PlotPointInFrame[] = [
      { x: 30, y: 60 },
      { x: 32, y: 61 },
      { x: 70, y: 20 },
    ];

    expect(planPlotLabels(points, INSET)).toEqual(planPlotLabels(points, INSET));
  });

  it('anchors edge labels inward', () => {
    expect(plotLabelAnchor(8)).toBe('left');
    expect(plotLabelAnchor(50)).toBe('center');
    expect(plotLabelAnchor(94)).toBe('right');
  });
});
