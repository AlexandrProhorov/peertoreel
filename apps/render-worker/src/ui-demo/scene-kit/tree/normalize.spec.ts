import { describe, expect, it } from 'vitest';
import { UI_THEMES } from '../themes.js';
import { bumpFill, normalizeFills } from './normalize.js';
import { isLayoutNode, type TreeNode } from './schema.js';

const theme = UI_THEMES['studio-dark'];
const text = (value = 'Текст'): TreeNode => ({ type: 'text', value, token: 'body' });

describe('fill normalization', () => {
  it('bumps a page-background card to the surface so it can be seen', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [{ type: 'card', fill: 'background', children: [text()] }],
    };
    const normalized = normalizeFills(tree, theme, theme.background);
    const card = isLayoutNode(normalized) ? normalized.children[0] : null;

    expect(card?.type === 'card' ? card.fill : null).toBe('surface');
  });

  it('flips a surface card nested in a surface plate back to background', () => {
    const tree: TreeNode = {
      type: 'card',
      fill: 'surface',
      children: [{ type: 'card', fill: 'surface', children: [text()] }],
    };
    const outer = normalizeFills(tree, theme, theme.background);
    const inner = outer.type === 'card' ? outer.children[0] : null;

    expect(inner?.type === 'card' ? inner.fill : null).toBe('background');
  });

  it('leaves an accent plate and a transparent plate as declared', () => {
    const tree: TreeNode = {
      type: 'stack',
      children: [
        { type: 'card', fill: 'accent', children: [text()] },
        { type: 'card', fill: 'none', children: [text()] },
      ],
    };
    const normalized = normalizeFills(tree, theme, theme.background);
    const [accent, none] = isLayoutNode(normalized) ? normalized.children : [];

    expect(accent?.type === 'card' ? accent.fill : null).toBe('accent');
    expect(none?.type === 'card' ? none.fill : null).toBe('none');
  });

  it('keeps the bump map explicit and small', () => {
    expect(bumpFill('background')).toBe('surface');
    expect(bumpFill('surface')).toBe('background');
    expect(bumpFill('accent')).toBe('accentInk');
    expect(bumpFill('muted')).toBe('muted');
  });
});

describe('ink normalization', () => {
  const text = (color?: 'ink' | 'muted' | 'accentInk'): TreeNode => ({
    type: 'text',
    value: 'Текст',
    token: 'body',
    ...(color === undefined ? {} : { color }),
  });

  it('repaints dark accent ink on a dark surface with the normal ink', () => {
    const tree: TreeNode = { type: 'card', fill: 'surface', children: [text('accentInk')] };
    const card = normalizeFills(tree, theme, theme.background);

    expect(card.type === 'card' ? card.children[0] : null).toMatchObject({ color: 'ink' });
  });

  it('repaints normal ink placed on the accent plate with accent ink', () => {
    const tree: TreeNode = { type: 'card', fill: 'accent', children: [text('ink')] };
    const card = normalizeFills(tree, theme, theme.background);

    expect(card.type === 'card' ? card.children[0] : null).toMatchObject({ color: 'accentInk' });
  });

  it('leaves readable muted copy alone', () => {
    const tree: TreeNode = { type: 'card', fill: 'surface', children: [text('muted')] };
    const card = normalizeFills(tree, theme, theme.background);

    expect(card.type === 'card' ? card.children[0] : null).toMatchObject({ color: 'muted' });
  });
});
