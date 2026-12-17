import { describe, expect, it } from 'vitest';
import type { FrameRequest } from './schema.js';
import { assignSeries } from './series.js';

const CARDS = ['🙂', '⚡', '💾', '🎧', '📡', '🌍'].map((emoji) => ({ emoji }));

const frame = (title: string, params: Record<string, string> = {}): FrameRequest => ({
  frameTitle: title,
  forms: [{ blocks: [{ block: 'cards', params }], slots: { cards: CARDS } }],
});

const layoutsOf = (frames: readonly FrameRequest[]): string[] =>
  frames.map((item) => {
    const form = item.forms[0];
    if (form === undefined || !('blocks' in form)) return '?';

    const layout = form.blocks[0]?.params?.layout;

    return typeof layout === 'string' ? layout : '?';
  });

describe('series for block forms', () => {
  it('fills an open layout without adjacent repeats', () => {
    const frames = Array.from({ length: 6 }, (_, index) => frame(`Кадр ${String(index + 1)}`));
    const series = assignSeries(frames, { seed: 7 });

    expect(series.measurement.frames).toBe(6);
    expect(series.measurement.adjacentRepeats).toBe(0);
    expect(series.measurement.unique).toBeGreaterThan(1);
    expect(layoutsOf(series.frames).every((layout) => layout !== '?')).toBe(true);
  });

  it('is deterministic for a seed', () => {
    const frames = Array.from({ length: 4 }, (_, index) => frame(`Кадр ${String(index + 1)}`));

    expect(assignSeries(frames, { seed: 3 })).toEqual(assignSeries(frames, { seed: 3 }));
  });

  it('never overrides an explicit layout', () => {
    const series = assignSeries(
      [frame('Один', { layout: 'list' }), frame('Два', { layout: 'list' })],
      { seed: 1 },
    );

    expect(layoutsOf(series.frames)).toEqual(['list', 'list']);
    expect(series.measurement.adjacentRepeats).toBe(1);
  });

  it('keeps only legal layouts', () => {
    const labelled = ['Аня', 'Скорость', 'Бэкап', 'Поддержка', 'Роутер'].map((label) => ({
      emoji: '•',
      label,
    }));
    const frames: FrameRequest[] = Array.from({ length: 3 }, (_, index) => ({
      frameTitle: `Кадр ${String(index + 1)}`,
      forms: [{ blocks: [{ block: 'cards' }], slots: { cards: labelled } }],
    }));
    const series = assignSeries(frames, { seed: 5 });

    // Five labelled cards: grid2 is odd, row allows at most three -> list only.
    expect(layoutsOf(series.frames)).toEqual(['list', 'list', 'list']);
  });
});
