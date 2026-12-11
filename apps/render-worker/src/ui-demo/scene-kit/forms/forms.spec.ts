import { describe, expect, it } from 'vitest';
import { treeIssues, type TreeNode } from '../tree/schema.js';
import { FormSpecError, compileForm, planForm } from './compile.js';
import { formKey } from './spec.js';
import {
  FEED_FORM,
  GRID_FORM,
  RECEIPT_FORM,
  SPLIT_FORM,
} from './fixtures.js';

const texts = (node: TreeNode): string[] => {
  if (node.type === 'text') return [node.value];
  if (!('children' in node)) return [];

  return node.children.flatMap((child) => texts(child));
};

const flowOf = (tree: TreeNode): TreeNode | undefined => {
  if (tree.type !== 'stack') return undefined;

  return tree.children.find((child) => child.type !== 'text');
};

describe('form spec validation', () => {
  it('accepts the feed fixture as is', () => {
    const plan = planForm(FEED_FORM);

    expect(plan.issues).toEqual([]);
    expect(plan.spec?.composition.entry).toBe('card');
  });

  it('rejects a row without values', () => {
    const plan = planForm({
      ...RECEIPT_FORM,
      slots: { items: [{ id: 'a', label: 'Без значения' }] },
    });

    expect(plan.issues).toContain(
      'missing: a row entry needs a value on every item (missing: a)',
    );
  });

  it('rejects a grid without columns', () => {
    const plan = planForm({
      composition: { ...GRID_FORM.composition, columns: undefined },
      slots: GRID_FORM.slots,
    });

    expect(plan.issues).toContain('missing: a grid form needs columns 2–3');
  });

  it('rejects a connector in a horizontal form', () => {
    const plan = planForm({
      composition: {
        entry: 'card',
        orientation: 'horizontal',
        connection: 'divider',
        distribution: 'between',
      },
      slots: { items: SPLIT_FORM.slots.items },
    });

    expect(plan.issues).toContain('incompatible: a horizontal form has no divider connector');
  });

  it('rejects too many entries for the orientation', () => {
    const plan = planForm({
      composition: {
        entry: 'card',
        orientation: 'horizontal',
        connection: 'none',
        distribution: 'between',
      },
      slots: {
        items: Array.from({ length: 4 }, (_, index) => ({ id: `i${String(index)}`, label: 'Пункт' })),
      },
    });

    expect(plan.issues).toContain('capacity: a horizontal form holds 2–3 entries, got 4');
  });

  it('reports an unknown axis as a schema issue', () => {
    const plan = planForm({
      composition: { ...FEED_FORM.composition, entry: 'ticket' },
      slots: FEED_FORM.slots,
    });

    expect(plan.spec).toBeNull();
    expect(plan.issues.join(' ')).toContain('composition.entry');
  });
});

describe('form compiler', () => {
  it('builds a feed as a vertical sequence with dividers', () => {
    const built = compileForm(FEED_FORM);

    expect(treeIssues(built.tree)).toEqual([]);
    const flow = flowOf(built.tree);
    expect(flow?.type).toBe('stack');
    if (flow?.type !== 'stack') return;
    expect(flow.children.map((child) => child.type)).toEqual([
      'card',
      'line',
      'card',
      'line',
      'card',
      'line',
      'card',
      'line',
      'card',
    ]);
  });

  it('turns the same two entries into a split without new code', () => {
    const feedTwo = compileForm({
      ...FEED_FORM,
      composition: { ...FEED_FORM.composition },
      slots: { items: SPLIT_FORM.slots.items },
    });
    const split = compileForm(SPLIT_FORM);

    expect(texts(split.tree)).toEqual(texts(feedTwo.tree));
    expect(flowOf(feedTwo.tree)?.type).toBe('stack');
    const splitFlow = flowOf(split.tree);
    expect(splitFlow?.type).toBe('row');
    if (splitFlow?.type === 'row') expect(splitFlow.justify).toBe('between');
  });

  it('builds a grid with the requested columns', () => {
    const built = compileForm(GRID_FORM);
    const flow = flowOf(built.tree);

    expect(flow?.type).toBe('grid');
    if (flow?.type !== 'grid') return;
    expect(flow.columns).toBe(2);
    expect(flow.children).toHaveLength(4);
  });

  it('builds a receipt from rows with values', () => {
    const built = compileForm(RECEIPT_FORM);
    const flow = flowOf(built.tree);

    expect(flow?.type).toBe('stack');
    if (flow?.type !== 'stack') return;
    expect(flow.children.map((child) => child.type)).toEqual([
      'row',
      'line',
      'row',
      'line',
      'row',
      'line',
      'row',
    ]);
    expect(texts(built.tree)).toContain('1 568 ₽');
  });

  it('keys a combination without the content', () => {
    expect(compileForm(FEED_FORM).key).toBe(formKey(FEED_FORM.composition));
    expect(compileForm(FEED_FORM).key).toBe('card/vertical/divider/start/');
  });

  it('refuses an impossible combination with a typed error', () => {
    expect(() =>
      compileForm({
        composition: { ...GRID_FORM.composition, connection: 'divider' },
        slots: GRID_FORM.slots,
      }),
    ).toThrow(FormSpecError);
  });

  it('is deterministic', () => {
    expect(compileForm(FEED_FORM)).toEqual(compileForm(FEED_FORM));
  });
});
