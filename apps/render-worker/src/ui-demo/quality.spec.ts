import { describe, expect, it } from 'vitest';
import { uiEpisodeSchema } from './spec.js';
import { lintQuality } from './scene-kit/quality.js';
import type { CompositionSpec } from './scene-kit/composition.js';

function scene(spec: CompositionSpec): unknown {
  return {
    schemaVersion: 1,
    themeId: 'studio-dark',
    captions: false,
    speech: [],
    scenes: [
      {
        id: 'quality',
        device: 'spec',
        durationSec: 2.5,
        revealSec: 1,
        themeId: 'studio-dark',
        spec,
      },
    ],
  };
}

function baseSpec(): CompositionSpec {
  return {
    kind: 'composition',
    elements: [
      {
        id: 'e1',
        primitive: 'card',
        layout: { x: 72, y: 600, width: 818, height: 420 },
        params: { background: '#161618', radius: 40, padding: 48 },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
      {
        id: 'e2',
        primitive: 'label',
        layout: { x: 120, y: 660, width: 700, height: 90 },
        params: {
          text: 'главная мысль',
          token: 'headline',
          tone: 'ink',
          weight: 700,
        },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
      {
        id: 'e3',
        primitive: 'label',
        layout: { x: 120, y: 780, width: 400, height: 80 },
        params: { text: 'деталь', token: 'label', tone: 'accent' },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
    ],
    sequence: [],
  };
}

function codes(spec: CompositionSpec): string[] {
  return lintQuality(spec).map((issue) => issue.code);
}

describe('quality gate', () => {
  it('accepts a scene with hierarchy, surface and accent', () => {
    expect(codes(baseSpec())).toEqual([]);
  });

  it('requires explicit token and tone for text', () => {
    const spec = baseSpec();
    spec.elements[1] = {
      ...spec.elements[1]!,
      params: { text: 'без стиля' },
    };

    expect(codes(spec)).toContain('style-required');
  });

  it('requires a readable hierarchy', () => {
    const spec = baseSpec();
    spec.elements = spec.elements.map((element) =>
      element.primitive === 'label'
        ? { ...element, params: { ...element.params, token: 'caption' } }
        : element,
    );

    expect(codes(spec)).toContain('hierarchy-required');
  });

  it('requires an accent element', () => {
    const spec = baseSpec();
    spec.elements[2] = {
      ...spec.elements[2]!,
      params: { text: 'деталь', token: 'label', tone: 'muted' },
    };

    expect(codes(spec)).toContain('accent-required');
  });

  it('rejects a surface that is almost the stage colour', () => {
    const spec = baseSpec();
    spec.elements[0] = {
      ...spec.elements[0]!,
      params: { background: '#0C0C0D' },
    };

    expect(codes(spec)).toContain('surface-visible');
  });

  it('compares a surface to the declared stage, not to the theme', () => {
    const spec = baseSpec();
    spec.elements[0] = {
      ...spec.elements[0]!,
      params: { background: '#FFFFFF' },
    };
    spec.elements.unshift({
      id: 'bg',
      primitive: 'stage',
      layout: { x: 0, y: 0, width: 1080, height: 1920 },
      params: { background: '#FFFFFF' },
      states: [],
      transitions: [],
      operations: [],
      links: [],
    });

    const issues = lintQuality(spec, 'studio-lime');

    expect(issues.map((issue) => issue.code)).toContain('surface-visible');
  });

  it('rejects a surface painted the cell colour of the grid it stands on', () => {
    const spec = baseSpec();
    spec.elements = [
      {
        id: 'cells',
        primitive: 'grid',
        layout: { x: 72, y: 300, width: 600, height: 400 },
        params: { columns: 4, rows: 3, gap: 16 },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
      {
        id: 'plate',
        primitive: 'card',
        layout: { x: 120, y: 380, width: 300, height: 200 },
        params: { background: '#CCFF00' },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
      ...baseSpec().elements.slice(1).map((element) => ({
        ...element,
        layout: { ...element.layout, x: 72, y: 100 },
      })),
    ];

    const issues = lintQuality(spec, 'studio-lime');

    expect(issues.map((issue) => issue.code)).toContain('surface-visible');
  });

  it('rejects low-contrast text', () => {
    const spec = baseSpec();
    spec.elements[0] = {
      ...spec.elements[0]!,
      params: { background: '#2B2B2B' },
    };
    spec.elements[1] = {
      ...spec.elements[1]!,
      params: { text: 'серое на сером', token: 'label', tone: 'muted' },
    };

    expect(codes(spec)).toContain('text-contrast');
  });

  it('trusts an explicit text colour over a tone', () => {
    /* Lime frame: the `surface` tone is light and unreadable there, the explicit
       ink is dark and readable. The renderer paints the explicit one, so the
       gate must read the same. */
    const spec = baseSpec();
    spec.elements[1] = {
      ...spec.elements[1]!,
      layout: { x: 72, y: 200, width: 700, height: 90 },
      params: {
        text: 'главная мысль',
        token: 'headline',
        tone: 'surface',
        textColor: '#0B0B0C',
      },
    };
    spec.elements[2] = {
      ...spec.elements[2]!,
      params: { text: 'деталь', token: 'label', textColor: '#FFFFFF' },
    };

    const issues = lintQuality(spec, 'studio-lime');

    expect(issues.map((issue) => issue.code)).not.toContain('text-contrast');
  });

  it('rejects a surface that stands empty', () => {
    const spec = baseSpec();
    spec.elements = [
      ...baseSpec().elements.slice(0, 1).map((element) => ({
        ...element,
        params: { background: '#161618' },
      })),
      {
        id: 'blank',
        primitive: 'card',
        layout: { x: 120, y: 1200, width: 300, height: 200 },
        params: { background: '#F3F3F5' },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
    ];

    expect(lintQuality(spec).map((issue) => issue.code)).toContain('empty-surface');
  });

  it('accepts a card that holds a label or sits inside another card', () => {
    const spec = baseSpec();
    spec.elements.push({
      id: 'nested',
      primitive: 'card',
      layout: { x: 200, y: 640, width: 300, height: 160 },
      params: { background: '#F3F3F5' },
      states: [],
      transitions: [],
      operations: [],
      links: [],
    });

    expect(lintQuality(spec).map((issue) => issue.code)).not.toContain('empty-surface');
  });

  it('accepts two blank shapes of different size as a size comparison', () => {
    const spec = baseSpec();
    spec.elements = [
      ...baseSpec().elements.slice(0, 1).map((element) => ({
        ...element,
        params: { background: '#161618' },
      })),
      {
        id: 'thin',
        primitive: 'card',
        layout: { x: 120, y: 300, width: 260, height: 320 },
        params: { background: '#F3F3F5' },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
      {
        id: 'thick',
        primitive: 'card',
        layout: { x: 600, y: 300, width: 260, height: 400 },
        params: { background: '#F3F3F5' },
        states: [],
        transitions: [],
        operations: [],
        links: [],
      },
    ];

    expect(lintQuality(spec).map((issue) => issue.code)).not.toContain('empty-surface');
  });

  it('rejects two identical blank shapes: a stack of empty cards says nothing', () => {
    const spec = baseSpec();
    const blank = {
      primitive: 'card',
      layout: { x: 200, y: 1200, width: 300, height: 200 },
      params: { background: '#F3F3F5' },
      states: [],
      transitions: [],
      operations: [],
      links: [],
    };
    spec.elements = [
      ...baseSpec().elements.slice(0, 1),
      { ...blank, id: 'blank-one' },
      { ...blank, id: 'blank-two', layout: { ...blank.layout, x: 215, y: 1215 } },
    ];

    expect(lintQuality(spec).map((issue) => issue.code)).toContain('empty-surface');
  });

  it('accepts a scene whose focus is declared instead of an accent block', () => {
    const spec = baseSpec();
    spec.elements[2] = {
      ...spec.elements[2]!,
      params: { text: 'деталь', token: 'label', tone: 'muted' },
    };
    spec.focus = 'e2';

    expect(codes(spec)).not.toContain('accent-required');
    expect(codes(spec)).not.toContain('hierarchy-required');
  });

  it('rejects an empty scene', () => {
    const spec = baseSpec();
    spec.elements = [spec.elements[0]!];

    expect(codes(spec)).toContain('density');
  });

  it('is enforced by the scene schema, not only by the helper', () => {
    const spec = baseSpec();
    spec.elements[1] = { ...spec.elements[1]!, params: { text: 'без стиля' } };

    expect(() => uiEpisodeSchema.parse(scene(spec))).toThrow(
      /quality\/style-required/,
    );
  });
});
