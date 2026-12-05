/**
 * Label placement for a trade-off plot, without measuring text.
 *
 * Labels sit above or below a point. Points close on both axes would put their
 * labels on the same spot, so same-side neighbours are stacked into vertical
 * lanes. The plan is a pure function of normalised coordinates (0–100 %), so
 * stills stay deterministic.
 */

export type PlotLabelSide = 'above' | 'below';

export interface PlotPointInFrame {
  /** Horizontal position in percent of the plot frame. */
  readonly x: number;
  /** Vertical position in percent, zero at the top. */
  readonly y: number;
}

export interface PlotLabelPlacement {
  readonly side: PlotLabelSide;
  /** Vertical lane inside the side; 0 is closest to the point. */
  readonly lane: number;
}

/** Pixels between the point and the first lane, and between lanes. */
export const PLOT_LABEL_GAP = 12;
export const PLOT_LABEL_LANE_STEP = 26;

const EDGE_SHARE = 15;

/** Keep a label from crossing the frame edge: anchor it inward near the sides. */
export function plotLabelAnchor(x: number): 'left' | 'center' | 'right' {
  if (x < EDGE_SHARE) return 'left';
  if (x > 100 - EDGE_SHARE) return 'right';

  return 'center';
}

const CLOSE_X = 10;
const CLOSE_Y = 8;
const EDGE = 15;
const MAX_LANES = 3;

const flip = (side: PlotLabelSide): PlotLabelSide => (side === 'above' ? 'below' : 'above');

function defaultSide(point: PlotPointInFrame, index: number, inset: number): PlotLabelSide {
  if (point.y < inset + EDGE) return 'below';
  if (point.y > 100 - inset - EDGE) return 'above';

  return index % 2 === 0 ? 'below' : 'above';
}

function close(a: PlotPointInFrame, b: PlotPointInFrame): boolean {
  return Math.abs(a.x - b.x) < CLOSE_X && Math.abs(a.y - b.y) < CLOSE_Y;
}

export function planPlotLabels(
  points: readonly PlotPointInFrame[],
  inset: number,
): PlotLabelPlacement[] {
  const placed: PlotLabelPlacement[] = [];

  return points.map((point, index) => {
    let side = defaultSide(point, index, inset);
    let lane = 0;

    for (let attempt = 0; attempt < MAX_LANES * 2; attempt += 1) {
      const taken = placed.some(
        (entry, other) =>
          other < index &&
          entry.side === side &&
          entry.lane === lane &&
          close(point, points[other] ?? point),
      );
      if (!taken) break;

      lane += 1;
      if (lane >= MAX_LANES) {
        side = flip(side);
        lane = 0;
      }
    }

    const placement = { side, lane };
    placed.push(placement);

    return placement;
  });
}
