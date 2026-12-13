import {
  CANVAS,
  CONTENT_BOUNDS,
  CRITICAL_SAFE_BOUNDS,
  PLATFORM_OVERLAY,
  boundsHeight,
  boundsWidth,
  contains,
  intersects,
  type Bounds,
} from '../scene-kit/platform.js';
import type { UiDevice } from '../spec.js';
import type {
  MeasuredBox,
  MeasuredRect,
  MeasuredSegment,
  SceneMeasurement,
  Violation,
} from './measure.js';

export interface LintGeometry {
  readonly canvas: { readonly width: number; readonly height: number };
  readonly platform: { readonly right: number; readonly bottom: number };
  readonly content: Bounds;
  readonly criticalSafe: Bounds;
}

export const DEFAULT_GEOMETRY: LintGeometry = {
  canvas: CANVAS,
  platform: PLATFORM_OVERLAY,
  content: CONTENT_BOUNDS,
  criticalSafe: CRITICAL_SAFE_BOUNDS,
};

/**
 * What a device must expose to the linter. Roles are `data-ui-critical` values;
 * a missing required role means the layout lost a piece of its contract.
 */
export const DEVICE_CONTRACTS: Record<
  UiDevice,
  { readonly surfaces: readonly string[]; readonly requiredRoles: readonly string[] }
> = {
  'prompt-card': {
    surfaces: ['card'],
    requiredRoles: ['card-text'],
  },
  'text-selection': {
    surfaces: [],
    requiredRoles: ['title', 'selected-line'],
  },
  'chat-reconstruction': {
    surfaces: [],
    requiredRoles: ['title', 'message'],
  },
  'title-stack': {
    surfaces: [],
    requiredRoles: ['title'],
  },
  'social-proof': {
    surfaces: [],
    requiredRoles: ['title', 'proof-text'],
  },
  'prediction-input': {
    surfaces: ['input'],
    requiredRoles: ['prompt-text', 'answer-text'],
  },
  'object-reveal': {
    surfaces: ['stage'],
    requiredRoles: ['caption'],
  },
  'input-transform': {
    surfaces: ['input'],
    requiredRoles: ['prompt-text'],
  },
  'impact-arrival': {
    surfaces: ['card'],
    requiredRoles: ['headline', 'index-label'],
  },
  'scale-break': {
    surfaces: [],
    requiredRoles: ['title', 'from-label', 'to-label'],
  },
  /** The renderer draws an arbitrary composition; its roles come from the spec. */
  spec: {
    surfaces: [],
    requiredRoles: [],
  },
  /** The tree owns its own spacing; the frame has no required roles. */
  tree: {
    surfaces: [],
    requiredRoles: [],
  },
};

const KNOWN_ROLES = new Set([
  'badge-label',
  'card-text',
  'caption',
  'title',
  'line',
  'selected-line',
  'message',
  'eyebrow',
  'subtitle',
  'proof-name',
  'proof-text',
  'prompt-text',
  'answer-text',
  'waiting-label',
  'headline',
  'index-label',
  'from-label',
  'to-label',
  'spec-text',
]);

const EDGE_EPSILON = 0.5;
/** Overlap smaller than one pixel of area is a rounding artefact, not a collision. */
const MIN_OVERLAP_AREA = 1;
/** A related pair overlaps on purpose; an unrelated one needs 10 % of the smaller box. */
const UNRELATED_OVERLAP_SHARE = 0.1;
/** Below half the body band a frame reads as empty, even when nothing overflows. */
const SPARSE_BODY = 0.5;
/** A big region may round by a share of itself; a small box may not. */
const OVERFLOW_SHARE = 0.02;
const OVERFLOW_MIN = 4;

function toBounds(rect: MeasuredRect): Bounds {
  return {
    left: rect.x,
    top: rect.y,
    right: rect.x + rect.width,
    bottom: rect.y + rect.height,
  };
}

function canvasBounds(geometry: LintGeometry): Bounds {
  return {
    left: 0,
    top: 0,
    right: geometry.canvas.width,
    bottom: geometry.canvas.height,
  };
}

function platformZones(geometry: LintGeometry): Array<{
  name: string;
  bounds: Bounds;
}> {
  return [
    {
      name: 'right rail',
      bounds: {
        left: geometry.canvas.width - geometry.platform.right,
        top: 0,
        right: geometry.canvas.width,
        bottom: geometry.canvas.height,
      },
    },
    {
      name: 'bottom bar',
      bounds: {
        left: 0,
        top: geometry.canvas.height - geometry.platform.bottom,
        right: geometry.canvas.width,
        bottom: geometry.canvas.height,
      },
    },
  ];
}

function shrunk(bounds: Bounds, amount: number): Bounds {
  return {
    left: bounds.left + amount,
    top: bounds.top + amount,
    right: bounds.right - amount,
    bottom: bounds.bottom - amount,
  };
}

function overlapArea(a: Bounds, b: Bounds): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);

  return width > 0 && height > 0 ? width * height : 0;
}

/**
 * Liang–Barsky: does the painted segment cross the rectangle? A line's
 * bounding box lies about a diagonal, so the segment is checked directly.
 */
export function segmentCrossesRect(
  segment: MeasuredSegment,
  rect: MeasuredRect,
  inset = 0,
): boolean {
  const left = rect.x + inset;
  const right = rect.x + rect.width - inset;
  const top = rect.y + inset;
  const bottom = rect.y + rect.height - inset;

  if (right <= left || bottom <= top) {
    return false;
  }

  const dx = segment.x2 - segment.x1;
  const dy = segment.y2 - segment.y1;
  let t0 = 0;
  let t1 = 1;
  const edges: ReadonlyArray<readonly [number, number]> = [
    [-dx, segment.x1 - left],
    [dx, right - segment.x1],
    [-dy, segment.y1 - top],
    [dy, bottom - segment.y1],
  ];

  for (const [p, q] of edges) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) {
        return false;
      }

      continue;
    }

    const r = q / p;

    if (p < 0) {
      if (r > t1) {
        return false;
      }

      t0 = Math.max(t0, r);
    } else {
      if (r < t0) {
        return false;
      }

      t1 = Math.min(t1, r);
    }
  }

  return t0 <= t1;
}

function formatRect(rect: MeasuredRect): string {
  return `x=${Math.round(rect.x)} y=${Math.round(rect.y)} w=${Math.round(rect.width)} h=${Math.round(rect.height)}`;
}

export function lintScene(
  measurement: SceneMeasurement,
  geometry: LintGeometry = DEFAULT_GEOMETRY,
): Violation[] {
  const violations: Violation[] = [];
  const add = (
    rule: Violation['rule'],
    element: string,
    message: string,
    rect?: MeasuredRect,
    severity: Violation['severity'] = 'error',
  ): void => {
    violations.push({
      sceneId: measurement.sceneId,
      device: measurement.device,
      frame: measurement.frame,
      rule,
      severity,
      element,
      message,
      ...(rect === undefined ? {} : { rect }),
    });
  };

  /* The tree owns its spacing and has no device contract: measure only what the
     tree declares (line limits, frame overflow) and skip spec safe-zone rules. */
  if (measurement.device === 'tree') {
    for (const box of measurement.boxes) {
      if (box.lines !== undefined && box.maxLines !== undefined && box.lines > box.maxLines) {
        add(
          'tree-lines',
          box.name,
          `text needs ${String(box.lines)} line(s), maxLines is ${String(box.maxLines)}: «${box.text ?? ''}»`,
          box.rect,
        );
      }

      if (box.name === 'tree-root' || box.name === 'tree-box') {
        const overY = (box.contentHeight ?? 0) - (box.boxHeight ?? 0);
        const overX = (box.contentWidth ?? 0) - (box.boxWidth ?? 0);
        const limitY = Math.max(OVERFLOW_MIN, (box.boxHeight ?? 0) * OVERFLOW_SHARE);
        const limitX = Math.max(OVERFLOW_MIN, (box.boxWidth ?? 0) * OVERFLOW_SHARE);

        if (
          (box.overflowY === true && overY > limitY) ||
          (box.overflowX === true && overX > limitX)
        ) {
          add(
            'tree-overflow',
            box.name === 'tree-root' ? 'root' : 'card',
            overX > limitX
              ? `content is ${String(Math.round(box.contentWidth ?? 0))} px wide in ${String(Math.round(box.boxWidth ?? 0))} px`
              : `content is ${String(Math.round(box.contentHeight ?? 0))} px tall in ${String(Math.round(box.boxHeight ?? 0))} px`,
            box.rect,
          );
        }
      }

      /* A flex child keeps the frame size while its own content spills below;
         the visible symptom is copy painted outside the canvas. */
      if (box.name === 'tree-text') {
        const bottom = box.rect.y + box.rect.height;
        const right = box.rect.x + box.rect.width;

        if (bottom > geometry.canvas.height + 1 || right > geometry.canvas.width + 1 || box.rect.x < -1 || box.rect.y < -1) {
          add(
            'tree-overflow',
            'text',
            `text is painted outside the frame (x=${String(Math.round(box.rect.x))} y=${String(Math.round(box.rect.y))} w=${String(Math.round(box.rect.width))} h=${String(Math.round(box.rect.height))})`,
            box.rect,
          );
        }
      }

      if (box.outsideBand === true) {
        add(
          'tree-band-overflow',
          box.band ?? 'band',
          `text leaves the ${box.band ?? 'frame'} band: «${box.text ?? ''}»`,
          box.rect,
        );
      }
    }

    /* A frame with a body but almost no content in it: the layout is legal and
       the copy fits, yet the frame reads as empty. A warning, not an error. */
    const bodyBand = measurement.boxes.find(
      (box) => box.name === 'tree-band' && box.band === 'body',
    );
    const bodyTexts = measurement.boxes.filter(
      (box) => box.name === 'tree-text' && box.band === 'body',
    );

    if (bodyBand !== undefined && bodyBand.rect.height > 0 && bodyTexts.length > 0) {
      const top = Math.min(...bodyTexts.map((box) => box.rect.y));
      const bottom = Math.max(...bodyTexts.map((box) => box.rect.y + box.rect.height));
      const coverage = (bottom - top) / bodyBand.rect.height;

      if (coverage < SPARSE_BODY) {
        add(
          'frame-sparse',
          'body',
          `body is ${String(Math.round(coverage * 100))}% covered (min ${String(SPARSE_BODY * 100)}%)`,
          bodyBand.rect,
          'warning',
        );
      }
    }

    return violations;
  }

  const contract = DEVICE_CONTRACTS[measurement.device as UiDevice];

  if (contract === undefined) {
    add('contract', measurement.device, `Unknown device "${measurement.device}"`);
    return violations;
  }

  const criticals = measurement.boxes.filter((box) => box.kind === 'critical');
  const surfaces = new Map(
    measurement.boxes
      .filter((box) => box.kind === 'surface')
      .map((box) => [box.name, box]),
  );

  if (!measurement.fontsReady) {
    add('font-fallback', 'document', 'Onest did not finish loading before measurement');
  }

  for (const surface of contract.surfaces) {
    if (!surfaces.has(surface)) {
      add('contract', surface, `Device "${measurement.device}" did not render surface "${surface}"`);
    }
  }

  for (const role of contract.requiredRoles) {
    if (!criticals.some((box) => box.name === role)) {
      add('contract', role, `Device "${measurement.device}" is missing critical role "${role}"`);
    }
  }

  const deviceBounds = canvasBounds(geometry);
  const shrunkDevice = shrunk(deviceBounds, EDGE_EPSILON);
  const shrunkContent = shrunk(geometry.content, EDGE_EPSILON);

  for (const box of criticals) {
    const bounds = toBounds(box.rect);

    if (!KNOWN_ROLES.has(box.name)) {
      add('contract', box.name, `Unknown critical role "${box.name}"`, box.rect, 'warning');
    }

    if (!contains(shrunkDevice, bounds)) {
      add(
        'critical-outside-device',
        box.name,
        `Text leaves the device: ${formatRect(box.rect)}`,
        box.rect,
      );
    }

    if (!contains(shrunkContent, bounds)) {
      add(
        'critical-outside-content',
        box.name,
        `Text leaves the content bounds: ${formatRect(box.rect)}`,
        box.rect,
      );
    }

    for (const zone of platformZones(geometry)) {
      if (overlapArea(bounds, zone.bounds) > MIN_OVERLAP_AREA) {
        add(
          'critical-in-platform-zone',
          box.name,
          `Text crosses the ${zone.name}: ${formatRect(box.rect)}`,
          box.rect,
        );
      }
    }

    if (box.overflowText === true) {
      add(
        'text-overflow',
        box.name,
        `Text is taller or wider than its own box: ${formatRect(box.rect)}`,
        box.rect,
      );
    }

    if (box.overflowX === true || box.overflowY === true) {
      add(
        'content-clipped',
        box.name,
        `Text is clipped (overflowX=${String(box.overflowX)} overflowY=${String(box.overflowY)})`,
        box.rect,
      );
    }

    if (box.fontFamily !== undefined && !box.fontFamily.includes('Onest')) {
      add(
        'font-fallback',
        box.name,
        `Fallback font in use: "${box.fontFamily}"`,
        box.rect,
      );
    }

    if (box.within !== undefined && box.within !== null) {
      const surface = surfaces.get(box.within);

      if (surface === undefined) {
        add(
          'contract',
          box.name,
          `Critical "${box.name}" expects surface "${box.within}" that does not exist`,
          box.rect,
        );
      } else if (!contains(shrunk(toBounds(surface.rect), EDGE_EPSILON), bounds)) {
        add(
          'critical-outside-content',
          box.name,
          `Text leaves surface "${box.within}": ${formatRect(box.rect)}`,
          box.rect,
        );
      }
    }
  }

  for (let i = 0; i < criticals.length; i += 1) {
    for (let j = i + 1; j < criticals.length; j += 1) {
      const first = criticals[i];
      const second = criticals[j];

      if (first === undefined || second === undefined) {
        continue;
      }

      if (first.overlapAllowed === true || second.overlapAllowed === true) {
        continue;
      }

      if (
        intersects(
          shrunk(toBounds(first.rect), MIN_OVERLAP_AREA),
          shrunk(toBounds(second.rect), MIN_OVERLAP_AREA),
        )
      ) {
        add(
          'critical-overlap',
          `${first.name}+${second.name}`,
          `Critical boxes overlap: "${first.name}" and "${second.name}"`,
          first.rect,
        );
      }
    }
  }

  /* A surface is not only a background: a rail or a bar that runs to the screen
     edge crosses the content margin and, on TikTok, the platform rail. A
     full-frame backdrop is a backdrop, not a surface out of bounds. */
  const backdrop = geometry.canvas.width * geometry.canvas.height * 0.9;

  for (const box of measurement.boxes) {
    if (box.kind !== 'surface' || box.rect.width * box.rect.height >= backdrop) {
      continue;
    }

    if (!contains(shrunkContent, toBounds(box.rect))) {
      add(
        'surface-outside-content',
        box.name,
        `Surface leaves the content bounds: ${formatRect(box.rect)}`,
        box.rect,
        'warning',
      );
    }
  }

  /* The spec can be clean and the frame still broken: two surfaces the model
     placed side by side may paint over each other. Containment is design (a chip
     inside a card); a real intersection of unrelated boxes is not. The stage is
     a backdrop, not a sibling: it is under everything by definition. */
  const content = measurement.boxes.filter((box) => box.kind !== 'device');
  const backdropArea = geometry.canvas.width * geometry.canvas.height * 0.9;
  const isBackdrop = (box: MeasuredBox): boolean =>
    box.rect.width * box.rect.height >= backdropArea;

  for (let i = 0; i < content.length; i += 1) {
    for (let j = i + 1; j < content.length; j += 1) {
      const first = content[i];
      const second = content[j];

      if (first === undefined || second === undefined) {
        continue;
      }

      if (first.kind === 'critical' && second.kind === 'critical') {
        continue;
      }

      if (isBackdrop(first) || isBackdrop(second)) {
        continue;
      }

      if (first.overlapAllowed === true || second.overlapAllowed === true) {
        continue;
      }

      if (
        contains(toBounds(first.rect), toBounds(second.rect)) ||
        contains(toBounds(second.rect), toBounds(first.rect))
      ) {
        continue;
      }

      const area = overlapArea(toBounds(first.rect), toBounds(second.rect));
      const smaller = Math.min(
        first.rect.width * first.rect.height,
        second.rect.width * second.rect.height,
      );

      if (area > MIN_OVERLAP_AREA && area >= smaller * UNRELATED_OVERLAP_SHARE) {
        add(
          'unrelated-overlap',
          `${first.name}+${second.name}`,
          `Unrelated boxes overlap: "${first.name}" and "${second.name}"`,
          first.rect,
          'warning',
        );
      }
    }
  }

  /* A primitive must not run through the film's text: a diagonal behind a title
     reads as a strikethrough, not a style. A line is checked by its painted
     segment; a surface by the two boxes. A surface that contains the text is its
     background, and a backdrop is under everything. */
  for (const text of measurement.boxes) {
    /* Only the spoken thesis is protected: a service label may sit on a card. */
    if (text.kind !== 'critical' || text.thesis !== true) {
      continue;
    }

    for (const box of measurement.boxes) {
      if (box === text || box.kind === 'device') {
        continue;
      }

      if (box.elementId !== undefined && box.elementId === text.elementId) {
        continue;
      }

      if (box.kind !== 'line' && box.kind !== 'surface') {
        continue;
      }

      if (isBackdrop(box)) {
        continue;
      }

      if (box.kind === 'line') {
        if (
          box.segment !== undefined &&
          segmentCrossesRect(box.segment, text.rect, 3)
        ) {
          add(
            'text-crossed',
            `${box.name}+${text.name}`,
            `Line crosses text "${text.name}"`,
            text.rect,
          );
        }

        continue;
      }

      /* A surface painted before the text is its background, even when it does
         not contain it; one painted after covers the words, even when it would
         contain them. Order unknown: fall back to containment. */
      if (box.order !== undefined && text.order !== undefined) {
        if (box.order < text.order) {
          continue;
        }
      } else if (contains(toBounds(box.rect), toBounds(text.rect))) {
        continue;
      }

      if (overlapArea(toBounds(box.rect), toBounds(text.rect)) > 4) {
        add(
          'text-crossed',
          `${box.name}+${text.name}`,
          `"${box.name}" paints over text "${text.name}"`,
          text.rect,
        );
      }
    }
  }

  /* A hole was tried and rejected: measured on vertical bands it fired on airy
     layouts as often as on broken ones (precision 0.40 on five labelled frames),
     and band height does not separate the two. A hole is a group with something
     missing, which needs grouping before it can be measured. */

  return violations;
}

export function lintMeasurements(
  measurements: readonly SceneMeasurement[],
  geometry: LintGeometry = DEFAULT_GEOMETRY,
): Violation[] {
  return measurements.flatMap((measurement) => lintScene(measurement, geometry));
}

/** Content area a device may use, for contract assertions in tests. */
export function usableContentSize(geometry: LintGeometry = DEFAULT_GEOMETRY) {
  return {
    width: boundsWidth(geometry.content),
    height: boundsHeight(geometry.content),
  };
}

export type { MeasuredBox };
