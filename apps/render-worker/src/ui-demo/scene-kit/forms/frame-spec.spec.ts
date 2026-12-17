import { describe, expect, it } from 'vitest';
import { treeIssues } from '../tree/schema.js';
import { FEED_FORM, SPLIT_FORM } from './fixtures.js';
import { compileFrame, frameIssues, frameKey, type FrameSpec } from './frame-spec.js';
import type { FormComposition } from './spec.js';

const composition: FormComposition = {
  entry: 'card',
  orientation: 'vertical',
  connection: 'divider',
  distribution: 'start',
};

const portalFrame: FrameSpec = {
  composition,
  placement: {
    form: { mode: 'portal', zone: 'middle-center' },
    caption: { zone: 'bottom-center' },
  },
};

describe('frame spec', () => {
  it('accepts a full-frame form without a zone', () => {
    const spec: FrameSpec = { composition, placement: { form: { mode: 'full' } } };

    expect(frameIssues(spec)).toEqual([]);
  });

  it('requires a zone for a portal form', () => {
    expect(
      frameIssues({ composition, placement: { form: { mode: 'portal' } } }),
    ).toContainEqual({ code: 'missing', message: 'a portal form needs a zone' });
  });

  it('keeps a caption out of a full frame and out of the form zone', () => {
    expect(
      frameIssues({
        composition,
        placement: { form: { mode: 'full' }, caption: { zone: 'bottom-center' } },
      }),
    ).toContainEqual({
      code: 'incompatible',
      message: 'a full-frame form cannot share the frame with a caption',
    });

    expect(
      frameIssues({
        composition,
        placement: {
          form: { mode: 'portal', zone: 'middle-center' },
          caption: { zone: 'middle-center' },
        },
      }),
    ).toContainEqual({ code: 'incompatible', message: 'the caption needs another zone' });
  });

  it('compiles a portal frame with a caption into a 3×3 grid', () => {
    const built = compileFrame(portalFrame, SPLIT_FORM.slots, 'Списание за месяц');

    expect(treeIssues(built.tree)).toEqual([]);
    expect(built.tree.type).toBe('grid');
    if (built.tree.type !== 'grid') return;
    expect(built.tree.children).toHaveLength(9);
    expect(built.tree.children.filter((child) => child.type === 'spacer')).toHaveLength(7);
    expect(built.tree.children[4]?.type).toBe('stack');
    expect(built.tree.children[7]?.type).toBe('stack');
  });

  it('keeps the full frame as the form tree', () => {
    const built = compileFrame({ composition, placement: { form: { mode: 'full' } } }, FEED_FORM.slots);

    expect(built.tree.type).toBe('stack');
  });

  it('keeps a portal to a short non-grid form', () => {
    const slots = {
      items: Array.from({ length: 5 }, (_, index) => ({
        id: `i${String(index)}`,
        label: 'Пункт',
      })),
    };
    const spec: FrameSpec = {
      composition,
      placement: { form: { mode: 'portal', zone: 'middle-center' } },
    };

    expect(frameIssues(spec, slots)).toContainEqual({
      code: 'missing',
      message: 'a portal holds 2–3 entries, got 5',
    });

    expect(
      frameIssues(
        {
          composition: { ...composition, orientation: 'grid', columns: 2 },
          placement: { form: { mode: 'portal', zone: 'middle-center' } },
        },
        { items: [{ id: 'a', label: 'A' }] },
      ),
    ).toContainEqual({ code: 'incompatible', message: 'a portal cannot show a grid' });
  });

  it('keys composition and placement together', () => {
    expect(frameKey(portalFrame)).toContain('portal|middle-center|bottom-center');
  });

  it('refuses an impossible frame', () => {
    expect(() =>
      compileFrame({ composition, placement: { form: { mode: 'portal' } } }, FEED_FORM.slots),
    ).toThrow('a portal form needs a zone');
  });
});
