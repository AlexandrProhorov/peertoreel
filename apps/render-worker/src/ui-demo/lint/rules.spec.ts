import { describe, expect, it } from 'vitest';
import type { MeasuredBox, MeasuredRect, SceneMeasurement } from './measure.js';
import { lintMeasurements, lintScene, segmentCrossesRect } from './rules.js';

function rect(x: number, y: number, width: number, height: number): MeasuredRect {
  return { x, y, width, height };
}

function box(
  kind: MeasuredBox['kind'],
  name: string,
  boxRect: MeasuredRect,
  extra: Partial<MeasuredBox> = {},
): MeasuredBox {
  return { kind, name, rect: boxRect, ...extra };
}

function measurement(overrides: Partial<SceneMeasurement> = {}): SceneMeasurement {
  return {
    sceneId: 'prompt-1',
    device: 'prompt-card',
    frame: 128,
    fontsReady: true,
    boxes: [
      box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
      box('surface', 'card', rect(72, 488, 936, 451)),
      box('critical', 'card-text', rect(132, 546, 758, 336), {
        fontFamily: 'Onest, sans-serif',
        within: 'card',
      }),
      box('critical', 'caption', rect(452, 1010, 176, 40), {
        fontFamily: 'Onest, sans-serif',
      }),
    ],
    ...overrides,
  };
}

describe('frame bands', () => {
  const tree = (boxes: MeasuredBox[]): SceneMeasurement => ({
    sceneId: 'frame',
    device: 'tree',
    frame: 84,
    fontsReady: true,
    boxes,
  });
  const bodyBand = box('surface', 'tree-band', rect(32, 390, 1016, 1140), { band: 'body' });
  const headerBand = box('surface', 'tree-band', rect(32, 32, 1016, 342), { band: 'header' });

  it('flags text that leaves its band', () => {
    const violations = lintScene(
      tree([
        headerBand,
        bodyBand,
        box('critical', 'tree-text', rect(40, 370, 200, 40), {
          band: 'body',
          outsideBand: true,
          text: 'вылезло',
        }),
      ]),
    );

    expect(violations.map((violation) => violation.rule)).toContain('tree-band-overflow');
  });

  it('warns when the body is mostly empty', () => {
    const violations = lintScene(
      tree([
        bodyBand,
        box('critical', 'tree-text', rect(40, 400, 200, 40), {
          band: 'body',
          outsideBand: false,
        }),
        box('critical', 'tree-text', rect(40, 600, 200, 40), {
          band: 'body',
          outsideBand: false,
        }),
      ]),
    );
    const sparse = violations.find((violation) => violation.rule === 'frame-sparse');

    expect(sparse?.severity).toBe('warning');
  });

  it('does not warn when the body is covered', () => {
    const violations = lintScene(
      tree([
        bodyBand,
        box('critical', 'tree-text', rect(40, 400, 200, 40), {
          band: 'body',
          outsideBand: false,
        }),
        box('critical', 'tree-text', rect(40, 1400, 200, 40), {
          band: 'body',
          outsideBand: false,
        }),
      ]),
    );

    expect(violations.map((violation) => violation.rule)).not.toContain('frame-sparse');
  });
});

describe('ui lint rules', () => {
  it('accepts a layout that fits the content and platform bounds', () => {
    expect(lintScene(measurement())).toEqual([]);
  });

  it('reports text that leaves the device', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(1000, 546, 200, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
        ],
      }),
    );

    expect(violations.map((violation) => violation.rule)).toContain(
      'critical-outside-device',
    );
  });

  it('reports text outside the content bounds', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(0, 488, 1080, 451)),
          box('critical', 'card-text', rect(20, 546, 200, 100), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
        ],
      }),
    );

    expect(violations.map((violation) => violation.rule)).toContain(
      'critical-outside-content',
    );
  });

  it('reports text that crosses the platform rail', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 800, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
        ],
      }),
    );

    const rule = violations.find(
      (violation) => violation.rule === 'critical-in-platform-zone',
    );

    expect(rule?.message).toContain('right rail');
  });

  it('reports clipped text', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 758, 400), {
            fontFamily: 'Onest, sans-serif',
            overflowY: true,
            within: 'card',
          }),
        ],
      }),
    );

    expect(violations.map((violation) => violation.rule)).toContain(
      'content-clipped',
    );
  });

  it('reports text that overflows its own box even without clipping', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
            overflowText: true,
          }),
        ],
      }),
    );

    expect(violations.map((violation) => violation.rule)).toContain('text-overflow');
  });

  it('reports overlapping critical boxes', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
          box('critical', 'caption', rect(132, 700, 758, 100), {
            fontFamily: 'Onest, sans-serif',
          }),
        ],
      }),
    );

    expect(violations.map((violation) => violation.rule)).toContain(
      'critical-overlap',
    );
  });

  it('allows a declared intentional overlap', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
          box('critical', 'caption', rect(132, 700, 758, 100), {
            fontFamily: 'Onest, sans-serif',
            overlapAllowed: true,
          }),
        ],
      }),
    );

    expect(violations.map((violation) => violation.rule)).not.toContain(
      'critical-overlap',
    );
  });

  it('reports a fallback font and a font that never loaded', () => {
    const fallback = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Arial, sans-serif',
            within: 'card',
          }),
        ],
      }),
    );
    const notLoaded = lintScene(measurement({ fontsReady: false }));

    expect(
      fallback.some(
        (violation) =>
          violation.rule === 'font-fallback' &&
          violation.message.includes('Arial'),
      ),
    ).toBe(true);
    expect(
      notLoaded.some((violation) =>
        violation.message.includes('did not finish loading'),
      ),
    ).toBe(true);
  });

  it('reports contract violations: missing role, missing surface, unknown device', () => {
    const missingRole = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
        ],
      }),
    );
    const unknown = lintScene(
      measurement({ device: 'carousel' }),
    );

    expect(missingRole.map((violation) => violation.rule)).toContain('contract');
    expect(unknown[0]?.message).toContain('Unknown device');
  });

  it('warns about an unknown critical role without failing the scene', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
          box('critical', 'typo-role', rect(132, 900, 100, 40), {
            fontFamily: 'Onest, sans-serif',
          }),
        ],
      }),
    );

    expect(
      violations.find((violation) => violation.element === 'typo-role')
        ?.severity,
    ).toBe('warning');
  });

  it('reports a surface that runs past the content bounds', () => {
    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('surface', 'rail', rect(240, 1200, 840, 20)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
        ],
      }),
    );

    const outside = violations.find((violation) => violation.rule === 'surface-outside-content');

    expect(outside).toBeDefined();
    expect(outside?.severity).toBe('warning');
  });

  it('reports unrelated boxes that paint over each other', () => {    const violations = lintScene(
      measurement({
        boxes: [
          box('device', 'prompt-card', rect(0, 0, 1080, 1920)),
          box('surface', 'card', rect(72, 488, 936, 451)),
          box('surface', 'badge', rect(600, 700, 300, 200)),
          box('critical', 'card-text', rect(132, 546, 758, 336), {
            fontFamily: 'Onest, sans-serif',
            within: 'card',
          }),
        ],
      }),
    );

    const overlap = violations.find((violation) => violation.rule === 'unrelated-overlap');

    expect(overlap).toBeDefined();
    expect(overlap?.severity).toBe('warning');
  });

  it('lints every scene in a batch', () => {
    const violations = lintMeasurements([
      measurement(),
      measurement({ sceneId: 'chat', device: 'chat-reconstruction', boxes: [] }),
    ]);

    expect(violations.length).toBeGreaterThan(0);
    expect(
      violations.every((violation) => violation.sceneId === 'chat'),
    ).toBe(true);
  });

  it('checks the painted segment, not the diagonal bounding box', () => {
    const diagonal = { x1: 0, y1: 0, x2: 100, y2: 100 };

    expect(segmentCrossesRect(diagonal, rect(30, 30, 20, 20))).toBe(true);
    /* Inside the bounding box, far above the painted line. */
    expect(segmentCrossesRect(diagonal, rect(82, 0, 16, 10))).toBe(false);
  });

  it('flags a line painted across the film text and keeps it out of warnings', () => {
    const violations = lintScene(
      measurement({
        device: 'spec',
        boxes: [
          box('device', 'spec', rect(0, 0, 1080, 1920)),
          box('critical', 'spec-text', rect(72, 1200, 400, 100), {
            fontFamily: 'Onest, sans-serif',
            elementId: 'thesis',
            thesis: true,
          }),
          box('line', 'cross', rect(0, 1150, 1080, 400), {
            elementId: 'cross',
            segment: { x1: 0, y1: 1150, x2: 1080, y2: 1550 },
          }),
        ],
      }),
    );
    const crossed = violations.find(
      (violation) => violation.rule === 'text-crossed',
    );

    expect(crossed?.severity).toBe('error');
  });

  it('lets a card behind the thesis be its background but not one painted after', () => {
    const build = (cardOrder: number) =>
      lintScene(
        measurement({
          device: 'spec',
          boxes: [
            box('device', 'spec', rect(0, 0, 1080, 1920)),
            box('critical', 'spec-text', rect(72, 1200, 400, 100), {
              fontFamily: 'Onest, sans-serif',
              elementId: 'thesis',
              thesis: true,
              order: 5,
            }),
            box('surface', 'card', rect(72, 1100, 500, 400), {
              elementId: 'card',
              order: cardOrder,
            }),
          ],
        }),
      );

    expect(
      build(4).some((violation) => violation.rule === 'text-crossed'),
    ).toBe(false);
    expect(
      build(6).some((violation) => violation.rule === 'text-crossed'),
    ).toBe(true);
  });

  it('does not protect a service label from a surface', () => {
    const violations = lintScene(
      measurement({
        device: 'spec',
        boxes: [
          box('device', 'spec', rect(0, 0, 1080, 1920)),
          box('critical', 'spec-text', rect(72, 1200, 400, 100), {
            fontFamily: 'Onest, sans-serif',
            elementId: 'hint',
          }),
          box('surface', 'card', rect(72, 1100, 500, 400), {
            elementId: 'card',
          }),
        ],
      }),
    );

    expect(
      violations.some((violation) => violation.rule === 'text-crossed'),
    ).toBe(false);
  });
});
