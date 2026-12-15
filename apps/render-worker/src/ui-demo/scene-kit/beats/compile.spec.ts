import { describe, expect, it } from 'vitest';
import { card, selection, stack, text } from '../frames/blocks.js';
import { UI_THEMES } from '../themes.js';
import { layoutStyle, textStyle } from '../tree/style.js';
import { treeIssues, treeNodeSchema, type TreeNode } from '../tree/schema.js';
import { compileBeat, estimateTextWidth, fitThesis } from './compile.js';
import { beatPlanSchema, type BeatPlan } from './plan.js';

const line = (value: string, accent = false) => ({
  segments: [{ text: value, ...(accent ? { accent: true } : {}) }],
  plate: 'none' as const,
});

function block(): TreeNode {
  return card([text('карточка', 'body')], { fill: 'surface' });
}

const plan: BeatPlan = beatPlanSchema.parse({
  thesis: { lines: [line('вернёт таблицу')], align: 'center', plate: 'none' },
  shelves: [
    { share: 2, role: 'air' },
    { share: 1, role: 'thesis' },
    { share: 3, role: 'block', block: block() },
    { share: 4, role: 'air' },
  ],
});

describe('thesis fit', () => {
  it('measures width by font size', () => {
    expect(estimateTextWidth('проверь', 120)).toBeGreaterThan(estimateTextWidth('проверь', 64));
  });

  it('picks poster for a phrase that fills the frame width', () => {
    const fit = fitThesis([line('вернёт таблицу')], 1080 * 0.92);

    expect(fit.token).toBe('poster');
    expect(fit.maxLineWidth).toBeLessThanOrEqual(1080 * 0.92);
  });

  it('steps down when the longest line does not fit', () => {
    const fit = fitThesis([line('очень длинная строка заголовка')], 420);

    expect(['display', 'headline']).toContain(fit.token);
  });

  it('fits the longest of several lines', () => {
    const colonnade = fitThesis([line('раз'), line('двадцать четыре знака!')], 1080 * 0.92);

    expect(colonnade.token).not.toBe('poster');
  });
});

describe('beat compiler', () => {
  it('turns shelves into proportional shares and keeps the thesis in its shelf', () => {
    const compiled = compileBeat(plan);
    const root = compiled.tree;

    expect(root.type).toBe('stack');
    if (root.type !== 'stack') return;
    expect(root.children).toHaveLength(4);
    expect(root.children.map((child) => (child.type === 'stack' ? child.share : null))).toEqual([
      2, 1, 3, 4,
    ]);
    expect(treeIssues(root)).toEqual([]);
    expect(treeNodeSchema.safeParse(root).success).toBe(true);
    const rounded = (values: readonly number[]): number[] => values.map((value) => Math.round(value * 100));
    expect(rounded(compiled.shelves.map((shelf) => shelf.top))).toEqual([0, 20, 30, 60]);
    expect(rounded(compiled.shelves.map((shelf) => shelf.height))).toEqual([20, 10, 30, 40]);
  });

  it('is deterministic for the same plan', () => {
    expect(JSON.stringify(compileBeat(plan).tree)).toBe(JSON.stringify(compileBeat(plan).tree));
  });

  it('paints an accent thesis as a plate with accent ink', () => {
    const compiled = compileBeat({
      ...plan,
      thesis: { lines: [line('вот компании')], align: 'center', plate: 'accent' },
    });
    const root = compiled.tree;
    if (root.type !== 'stack') throw new Error('root is not a stack');
    const thesisShelf = root.children[1];
    if (thesisShelf?.type !== 'stack') throw new Error('thesis shelf is not a stack');
    const plate = thesisShelf.children[0];

    expect(plate?.type).toBe('card');
    if (plate?.type !== 'card') return;
    expect(plate.fill).toBe('accent');
    expect(JSON.stringify(plate)).toContain('accentInk');
  });

  it('rejects a plan without a thesis shelf or with a blockless block shelf', () => {
    expect(
      beatPlanSchema.safeParse({
        thesis: { lines: [line('тезис')] },
        shelves: [
          { share: 1, role: 'air' },
          { share: 1, role: 'air' },
        ],
      }).success,
    ).toBe(false);
    expect(
      beatPlanSchema.safeParse({
        thesis: { lines: [line('тезис')] },
        shelves: [
          { share: 1, role: 'thesis' },
          { share: 1, role: 'block' },
        ],
      }).success,
    ).toBe(false);
  });
});

describe('text weight override', () => {
  it('lets a role name a weight from the scale ladder', () => {
    const strong = textStyle({ type: 'text', value: 'сервис займов', token: 'body', weight: 700 }, UI_THEMES['studio-dark']);
    const plain = textStyle({ type: 'text', value: 'сервис займов', token: 'body' }, UI_THEMES['studio-dark']);

    expect(strong.fontWeight).toBe(700);
    expect(plain.fontWeight).toBe(400);
    expect(treeNodeSchema.safeParse({ type: 'text', value: 'x', token: 'body', weight: 700 }).success).toBe(true);
    expect(treeNodeSchema.safeParse({ type: 'text', value: 'x', token: 'body', weight: 300 }).success).toBe(false);
  });

  it('accepts a share on a layout stack inside a tree', () => {
    const shelf = stack([text('a', 'body')], { share: 2 });

    expect(treeNodeSchema.safeParse(shelf).success).toBe(true);
  });

  it('applies per-axis layout padding', () => {
    const shelf = stack([text('a', 'body')], { paddingX: 32, paddingY: 0 });

    expect(treeNodeSchema.safeParse(shelf).success).toBe(true);
    expect(layoutStyle(shelf).padding).toBe('0px 32px');
    expect(treeNodeSchema.safeParse(stack([text('a', 'body')], { paddingX: 25 })).success).toBe(false);
  });

  it('paints a single thesis line as an accent plate without changing other lines', () => {
    const compiled = compileBeat({
      ...plan,
      thesis: {
        lines: [
          { segments: [{ text: 'в моём' }], plate: 'none' },
          { segments: [{ text: 'телеграм-канале' }], plate: 'accent' },
        ],
        align: 'center',
        plate: 'none',
      },
    });
    const root = compiled.tree;
    if (root.type !== 'stack') throw new Error('root is not a stack');
    const thesisShelf = root.children[1];
    if (thesisShelf?.type !== 'stack') throw new Error('thesis shelf is not a stack');
    const block = thesisShelf.children[0];
    if (block?.type !== 'stack') throw new Error('thesis block is not a stack');

    expect(block.children[0]?.type).toBe('row');
    expect(block.children[1]?.type).toBe('card');
  });

  it('builds a selection node with accent brackets and handles', () => {
    const node = selection('отзываю согласие');

    expect(treeNodeSchema.safeParse(node).success).toBe(true);
    expect(treeNodeSchema.safeParse({ type: 'selection', value: '' }).success).toBe(false);
  });
});
