/**
 * Raw measurement contract between the browser probe and the Node-side rules.
 * Everything is scene-local: the probe subtracts the stage origin, so the rules
 * can compare against `platform.ts` constants directly.
 */
export interface MeasuredRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type MeasuredKind = 'device' | 'surface' | 'critical' | 'line';

export interface MeasuredSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}

export interface MeasuredBox {
  readonly kind: MeasuredKind;
  /** `data-ui-surface` value, `data-ui-critical` role, or the device id. */
  readonly name: string;
  readonly rect: MeasuredRect;
  /** A line's painted segment; its rect is only the bounding box. */
  readonly segment?: MeasuredSegment;
  readonly fontFamily?: string;
  readonly overflowX?: boolean;
  readonly overflowY?: boolean;
  /** Content is bigger than the element's own box, clipped or not. */
  readonly overflowText?: boolean;
  /** `data-ui-element`: which spec element this box belongs to. */
  readonly elementId?: string;
  readonly contentHeight?: number;
  readonly contentWidth?: number;
  readonly boxHeight?: number;
  readonly boxWidth?: number;
  readonly overlapAllowed?: boolean;
  /** `data-ui-thesis`: the spoken thesis no primitive may cross. */
  readonly thesis?: boolean;
  /** DOM paint order: a surface painted before the text is its background. */
  readonly order?: number;
  /** `data-ui-within`: the surface a critical box must stay inside. */
  readonly within?: string | null;
  readonly text?: string;
  /** Rendered line count of a tree text and its declared limit. */
  readonly lines?: number;
  readonly maxLines?: number;
  /** Frame band this box belongs to (`header`/`body`/`footer`). */
  readonly band?: string;
  /** A tree text that leaves its own band: the frame bands collapsed. */
  readonly outsideBand?: boolean;
}

export interface SceneMeasurement {
  readonly sceneId: string;
  readonly device: string;
  readonly frame: number;
  readonly fontsReady: boolean;
  readonly boxes: readonly MeasuredBox[];
}

export const LINT_LOG_PREFIX = '##ui-lint ';

export type LintRule =
  | 'critical-outside-device'
  | 'critical-outside-content'
  | 'surface-outside-content'
  | 'critical-in-platform-zone'
  | 'content-clipped'
  | 'text-overflow'
  | 'critical-overlap'
  | 'text-crossed'
  | 'unrelated-overlap'
  | 'font-fallback'
  | 'tree-lines'
  | 'tree-overflow'
  | 'tree-band-overflow'
  | 'frame-sparse'
  | 'contract';

export interface Violation {
  readonly sceneId: string;
  readonly device: string;
  readonly frame: number;
  readonly rule: LintRule;
  readonly severity: 'error' | 'warning';
  readonly element: string;
  readonly message: string;
  readonly rect?: MeasuredRect;
}
