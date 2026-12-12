import { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';
import {
  LINT_LOG_PREFIX,
  type MeasuredBox,
  type MeasuredRect,
  type SceneMeasurement,
} from './measure.js';

/**
 * Browser-side measurement. Runs inside the real Remotion page, after the fonts
 * are ready and layout has settled, then prints one JSON line that the CLI reads
 * from `onBrowserLog`. Rules live on the Node side and stay unit-testable.
 */

/** Line-height rounding is not a visible spill; the rules document 4px. */
const OVERFLOW_TOLERANCE = 4;
/** A band is a layout region, not a clip: a few px of type rounding are fine. */
const BAND_TOLERANCE = 6;
/**
 * Layout rect: the element's untransformed box relative to the scene root.
 * `getBoundingClientRect` inflates boxes for rotated/scaled elements, which
 * turns an entrance tilt into a false "text overlap". Containment and overlap
 * are layout properties, so they are measured from the offset chain; the visual
 * rect is only a fallback when the chain never reaches the root.
 */
function rectOf(element: HTMLElement, root: HTMLElement): MeasuredRect {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = element;
  let guard = 0;

  while (node !== null && node !== root && guard < 64) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
    guard += 1;
  }

  if (node === root) {
    return { x, y, width: element.offsetWidth, height: element.offsetHeight };
  }

  const rect = element.getBoundingClientRect();
  const origin = root.getBoundingClientRect();

  return {
    x: rect.x - origin.x,
    y: rect.y - origin.y,
    width: rect.width,
    height: rect.height,
  };
}

function clippingOf(element: HTMLElement): { x: boolean; y: boolean } {
  let node: HTMLElement | null = element;
  let x = false;
  let y = false;

  while (node !== null) {
    const style = window.getComputedStyle(node);
    const clipsX = style.overflowX !== 'visible';
    const clipsY = style.overflowY !== 'visible';

    if (clipsX && node.scrollWidth > node.clientWidth + OVERFLOW_TOLERANCE) {
      x = true;
    }

    if (clipsY && node.scrollHeight > node.clientHeight + OVERFLOW_TOLERANCE) {
      y = true;
    }

    node = node.parentElement;
  }

  return { x, y };
}

/** Typographic rounding stays under this; a visible spill is far above it. */
const OVERFLOW_SHARE = 0.06;
const OVERFLOW_FLOOR = 12;

function overflowsBy(content: number, box: number): boolean {
  return content - box > Math.max(OVERFLOW_FLOOR, box * OVERFLOW_SHARE);
}

function criticalBox(element: HTMLElement, root: HTMLElement): MeasuredBox {
  const clipping = clippingOf(element);
  const style = window.getComputedStyle(element);
  const within = element.dataset.uiWithin ?? null;

  return {
    kind: 'critical',
    name: element.dataset.uiCritical ?? 'unnamed',
    rect: rectOf(element, root),
    fontFamily: style.fontFamily,
    overflowX: clipping.x,
    overflowY: clipping.y,
    /* Only a box whose size is declared by the spec can "overflow": a
       content-sized element grows with its text, and its scroll metrics are
       noise. The 4px tolerance absorbs line-height rounding. */
    /* Overflow is measured on the scroll box, not only on a declared size: a
       block of text wraps, but a single long word paints past its box, and that
       is exactly the frame a reviewer sees as broken. Typographic rounding
       (a descender, a line-height of 1.67) must not count: the spill has to be
       visible, so a small tolerance is not enough and a share of the box is
       required. */
    overflowText:
      overflowsBy(element.scrollHeight, element.offsetHeight) ||
      overflowsBy(element.scrollWidth, element.offsetWidth),
    ...(element.dataset.uiElement === undefined
      ? {}
      : { elementId: element.dataset.uiElement }),
    contentHeight: element.scrollHeight,
    contentWidth: element.scrollWidth,
    boxHeight: element.offsetHeight,
    boxWidth: element.offsetWidth,
    overlapAllowed: element.dataset.uiOverlapAllowed === 'true',
    thesis: element.dataset.uiThesis === 'true',
    within,
    ...(element.textContent === null
      ? {}
      : { text: element.textContent.slice(0, 80) }),
  };
}

function measureDocument(): SceneMeasurement[] {
  const measurements: SceneMeasurement[] = [];

  for (const sceneRoot of document.querySelectorAll<HTMLElement>(
    '[data-ui-lint-scene]',
  )) {
    const root = sceneRoot;
    const sceneId = sceneRoot.dataset.uiLintScene ?? 'unknown';
    const frame = Number(sceneRoot.dataset.uiFrame ?? '0');
    const stage = sceneRoot.querySelector<HTMLElement>('[data-ui-stage]');
    const deviceElement = sceneRoot.querySelector<HTMLElement>(
      '[data-ui-device]',
    );
    const device = deviceElement?.dataset.uiDevice ?? 'unknown';
    const boxes: MeasuredBox[] = [];
    /* Paint order is DOM order: a card before the text is its background, a
       card after it covers the text. */
    const order = new Map<HTMLElement, number>();

    sceneRoot.querySelectorAll<HTMLElement>('[data-ui-element]').forEach((element, index) => {
      order.set(element, index);
    });

    if (stage !== null) {
      boxes.push({
        kind: 'device',
        name: device,
        rect: rectOf(stage, root),
      });
    }

    for (const surface of sceneRoot.querySelectorAll<HTMLElement>(
      '[data-ui-surface]',
    )) {
      boxes.push({
        kind: 'surface',
        name: surface.dataset.uiSurface ?? 'unnamed',
        rect: rectOf(surface, root),
        ...(order.has(surface) ? { order: order.get(surface) } : {}),
      });
    }

    for (const critical of sceneRoot.querySelectorAll<HTMLElement>(
      '[data-ui-critical]',
    )) {
      boxes.push({
        ...criticalBox(critical, root),
        ...(order.has(critical) ? { order: order.get(critical) } : {}),
      });
    }

    /* Tree text: the line count is a layout fact, the limit is declared by the
       frame contract. A tree without a limit reports no violation. */
    for (const text of sceneRoot.querySelectorAll<HTMLElement>('[data-tree-text]')) {
      const style = window.getComputedStyle(text);
      const lineHeight = Number.parseFloat(style.lineHeight);
      const height = text.offsetHeight;
      const lines =
        Number.isFinite(lineHeight) && lineHeight > 0
          ? Math.max(1, Math.round(height / lineHeight))
          : 1;
      const rawMax = text.dataset.treeMaxlines;
      const rect = rectOf(text, root);
      const bandNode = text.closest<HTMLElement>('[data-tree-band]');
      const band = bandNode?.dataset.treeBand;
      const bandRect = bandNode === null ? undefined : rectOf(bandNode, root);
      const bandLimit =
        bandRect === undefined
          ? BAND_TOLERANCE
          : Math.max(BAND_TOLERANCE, bandRect.height * 0.02);
      const outsideBand =
        bandRect === undefined
          ? undefined
          : rect.y < bandRect.y - bandLimit ||
            rect.y + rect.height > bandRect.y + bandRect.height + bandLimit ||
            rect.x < bandRect.x - bandLimit ||
            rect.x + rect.width > bandRect.x + bandRect.width + bandLimit;

      boxes.push({
        kind: 'critical',
        name: 'tree-text',
        rect,
        fontFamily: style.fontFamily,
        lines,
        ...(rawMax === undefined ? {} : { maxLines: Number(rawMax) }),
        ...(text.textContent === null ? {} : { text: text.textContent.slice(0, 80) }),
        ...(band === undefined ? {} : { band }),
        ...(outsideBand === undefined ? {} : { outsideBand }),
      });
    }

    for (const band of sceneRoot.querySelectorAll<HTMLElement>('[data-tree-band]')) {
      boxes.push({
        kind: 'surface',
        name: 'tree-band',
        band: band.dataset.treeBand ?? 'body',
        rect: rectOf(band, root),
      });
    }

    /* The tree root and its boxes report whether their content still fits. */
    for (const tree of sceneRoot.querySelectorAll<HTMLElement>('[data-tree-root]')) {
      boxes.push({
        kind: 'surface',
        name: 'tree-root',
        rect: rectOf(tree, root),
        overflowX: tree.scrollWidth > tree.clientWidth + OVERFLOW_TOLERANCE,
        overflowY: tree.scrollHeight > tree.clientHeight + OVERFLOW_TOLERANCE,
        contentHeight: tree.scrollHeight,
        boxHeight: tree.clientHeight,
        contentWidth: tree.scrollWidth,
        boxWidth: tree.clientWidth,
      });
    }

    for (const bar of sceneRoot.querySelectorAll<HTMLElement>('[data-tree-bar]')) {
      boxes.push({
        kind: 'surface',
        name: 'tree-bar',
        rect: rectOf(bar, root),
      });
    }

    for (const box of sceneRoot.querySelectorAll<HTMLElement>('[data-tree-box]')) {
      boxes.push({
        kind: 'surface',
        name: 'tree-box',
        rect: rectOf(box, root),
        overflowX: box.scrollWidth > box.clientWidth + OVERFLOW_TOLERANCE,
        overflowY: box.scrollHeight > box.clientHeight + OVERFLOW_TOLERANCE,
        contentHeight: box.scrollHeight,
        boxHeight: box.clientHeight,
        contentWidth: box.scrollWidth,
        boxWidth: box.clientWidth,
      });
    }

    /* A containing surface can clip its own copy while the copy itself grows
       with the text. These boxes are measured for overflow only; they take no
       part in the critical-overlap rules. */    for (const overflow of sceneRoot.querySelectorAll<HTMLElement>(
      '[data-ui-overflow]',
    )) {
      boxes.push({
        ...criticalBox(overflow, root),
        kind: 'surface',
        name: overflow.dataset.uiOverflow ?? 'overflow',
        ...(order.has(overflow) ? { order: order.get(overflow) } : {}),
      });
    }

    /* Lines paint a segment inside a full-frame SVG: a bounding box would lie
       about where they are, so the segment itself travels to the rules. */
    for (const line of sceneRoot.querySelectorAll<HTMLElement>('[data-ui-line]')) {
      const parts = (line.dataset.uiLine ?? '').split(',').map(Number);

      if (parts.length !== 4 || !parts.every((value) => Number.isFinite(value))) {
        continue;
      }

      const [x1, y1, x2, y2] = parts as [number, number, number, number];
      const origin = rectOf(sceneRoot, root);

      boxes.push({
        kind: 'line',
        name: line.dataset.uiElement ?? 'line',
        rect: {
          x: Math.min(x1, x2) - origin.x,
          y: Math.min(y1, y2) - origin.y,
          width: Math.abs(x2 - x1),
          height: Math.abs(y2 - y1),
        },
        segment: {
          x1: x1 - origin.x,
          y1: y1 - origin.y,
          x2: x2 - origin.x,
          y2: y2 - origin.y,
        },
        ...(line.dataset.uiElement === undefined
          ? {}
          : { elementId: line.dataset.uiElement }),
      });
    }

    measurements.push({
      sceneId,
      device,
      frame,
      fontsReady:
        document.fonts.check('600 56px Onest') &&
        document.fonts.check('800 92px Onest'),
      boxes,
    });
  }

  return measurements;
}

export function LintProbe() {
  const [handle] = useState(() => delayRender('ui-lint measurement'));

  useEffect(() => {
    let cancelled = false;

    const run = async (): Promise<void> => {
      await document.fonts.ready;
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

      const measurements = measureDocument();

      console.log(`${LINT_LOG_PREFIX}${JSON.stringify(measurements)}`);

      if (!cancelled) {
        continueRender(handle);
      }
    };

    run().catch((error: unknown) => {
      console.error(
        `${LINT_LOG_PREFIX}${JSON.stringify({
          error: error instanceof Error ? error.message : String(error),
        })}`,
      );

      if (!cancelled) {
        continueRender(handle);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [handle]);

  return null;
}
