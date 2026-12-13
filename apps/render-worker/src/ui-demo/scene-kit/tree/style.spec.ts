import { describe, expect, it } from 'vitest';
import { UI_THEMES } from '../themes.js';
import { TYPE_SCALE } from '../typography.js';
import {
  badgeStyle,
  barStyles,
  cardStyle,
  layoutStyle,
  lineStyle,
  plotStyles,
  textStyle,
  TREE_STYLE,
} from './style.js';

const theme = UI_THEMES['studio-dark'];
const copy = { type: 'text' as const, value: 'Текст', token: 'body' as const };

describe('element style', () => {
  it('takes a card plate from the preset, not from the renderer', () => {
    const style = cardStyle({ type: 'card', children: [copy] }, theme);

    expect(style.borderRadius).toBe(TREE_STYLE.card.radius);
    expect(style.padding).toBe(`${String(TREE_STYLE.card.padding)}px ${String(TREE_STYLE.card.padding)}px`);
    expect(style.background).toBe(theme.surface);
  });

  it('resolves a card fill through a theme role', () => {
    const style = cardStyle({ type: 'card', fill: 'accent', children: [copy] }, theme);

    expect(style.background).toBe(theme.accent);
  });

  it('drops the plate when the preset declares no fill', () => {
    const style = cardStyle({ type: 'card', fill: 'none', children: [copy] }, theme);

    expect(style.background).toBe('transparent');
  });

  it('draws the emphasis marker as a card edge, not a layout level', () => {
    const start = cardStyle({ type: 'card', marker: 'start', children: [copy] }, theme);
    const end = cardStyle({ type: 'card', marker: 'end', children: [copy] }, theme);

    expect(start.borderLeft).toBe(`4px solid ${theme.accent}`);
    expect(end.borderRight).toBe(`4px solid ${theme.accent}`);
  });

  it('lays the card children out with the card inner layout', () => {
    const asRow = cardStyle({ type: 'card', layout: 'row', gap: 8, children: [copy] }, theme);
    const asStack = cardStyle({ type: 'card', children: [copy] }, theme);

    expect(asRow.flexDirection).toBe('row');
    expect(asRow.gap).toBe(8);
    expect(asStack.flexDirection).toBe('column');
  });

  it('keeps the badge look from the preset', () => {
    const style = badgeStyle({ type: 'badge', value: '−40 %' }, theme);

    expect(style.padding).toBe(
      `${String(TREE_STYLE.badge.paddingY)}px ${String(TREE_STYLE.badge.paddingX)}px`,
    );
    expect(style.borderRadius).toBe(TREE_STYLE.badge.radius);
    expect(style.background).toBe(theme.accent);
    expect(style.color).toBe(theme.accentInk);
    expect(style.fontSize).toBe(TYPE_SCALE.caption.fontSize);
    expect(style.fontWeight).toBe(TREE_STYLE.badge.weight);
  });

  it('swaps the badge plate for the surface tone', () => {
    const style = badgeStyle({ type: 'badge', value: '−40 %', tone: 'surface' }, theme);

    expect(style.background).toBe(theme.surface);
    expect(style.color).toBe(theme.ink);
  });

  it('reads text colour and size from the theme and the token', () => {
    const style = textStyle({ type: 'text', value: 'Текст', token: 'body' }, theme);
    const muted = textStyle({ type: 'text', value: 'Текст', token: 'body', color: 'muted' }, theme);

    expect(style.fontSize).toBe(TYPE_SCALE.body.fontSize);
    expect(style.color).toBe(theme.ink);
    expect(muted.color).toBe(theme.muted);
  });

  it('never wraps copy unless the plan asks for a paragraph', () => {
    const plain = textStyle({ type: 'text', value: 'alarms', token: 'caption' }, theme);
    const paragraph = textStyle({ type: 'text', value: 'Длинная строка', token: 'body', wrap: true }, theme);
    const legacy = textStyle({ type: 'text', value: 'alarms', token: 'caption', nowrap: true }, theme);

    expect(plain.whiteSpace).toBe('nowrap');
    expect(plain.wordBreak).toBe('normal');
    expect(paragraph.whiteSpace).toBe('pre-wrap');
    expect(paragraph.wordBreak).toBe('break-word');
    expect(legacy.whiteSpace).toBe('nowrap');
  });

  it('draws a line with the preset thickness and the muted role', () => {
    const style = lineStyle({ type: 'line' }, theme);

    expect(style.height).toBe(TREE_STYLE.line.thickness);
    expect(style.background).toBe(theme.muted);
  });

  it('turns the line into a vertical rail on request', () => {
    const style = lineStyle({ type: 'line', axis: 'y', thickness: 4, color: 'accent' }, theme);

    expect(style.width).toBe(4);
    expect(style.height).toBe('100%');
    expect(style.alignSelf).toBe('stretch');
    expect(style.background).toBe(theme.accent);
  });

  it('draws a proportional bar and its reference marker', () => {
    const styles = barStyles({ type: 'bar', ratio: 0.4, referenceRatio: 0.2 }, theme);

    expect(styles.track.background).toBe(theme.skeleton);
    expect(styles.fill.width).toBe('40%');
    expect(styles.fill.background).toBe(theme.accent);
    expect(styles.marker?.left).toBe('20%');
    expect(styles.marker?.transform).toBe('translateX(-50%)');
  });

  it('gives the trade-off plot a relative frame and accent points', () => {
    const styles = plotStyles(theme);

    expect(styles.frame.position).toBe('relative');
    expect(styles.frame.aspectRatio).toBe('1 / 1');
    expect(styles.point.background).toBe(theme.accent);
    expect(styles.axisLabel.color).toBe(theme.muted);
  });
});

describe('layout style', () => {
  it('lays a row along the horizontal axis and a stack along the vertical one', () => {
    expect(layoutStyle({ type: 'row', children: [] }).flexDirection).toBe('row');
    expect(layoutStyle({ type: 'stack', children: [] }).flexDirection).toBe('column');
  });

  it('sizes a grid by equal columns', () => {
    const style = layoutStyle({ type: 'grid', columns: 3, children: [] });

    expect(style.display).toBe('grid');
    expect(style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
  });

  it('pins an overlay to the declared place', () => {
    expect(layoutStyle({ type: 'overlay', place: 'top', children: [] })).toMatchObject({
      position: 'absolute',
      top: 0,
    });
    expect(layoutStyle({ type: 'overlay', children: [] })).toMatchObject({
      position: 'absolute',
      bottom: 0,
    });
  });
});
