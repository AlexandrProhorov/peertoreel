import { Img } from 'remotion';
import { Fragment, type CSSProperties, type ReactElement } from 'react';
import { assetSrcByKey } from '../../asset-src.js';
import type { UiTheme } from '../themes.js';
import type {
  LayoutNode,
  TreeBadge,
  TreeBar,
  TreeCard,
  TreeGrid,
  TreeIcon,
  TreeLine,
  TreeOverlay,
  TreePlot,
  TreePortal,
  TreeRow,
  TreeSelection,
  TreeSpacer,
  TreeStack,
  TreeText,
  TreeNode,
} from './schema.js';
import { reveal } from '../../timing.js';
import {
  badgeStyle,
  barStyles,
  cardStyle,
  emojiStyle,
  iconStyle,
  layoutStyle,
  lineStyle,
  plotStyles,
  portalStyle,
  selectionStyle,
  sizingStyle,
  textStyle,
} from './style.js';
import {
  PLOT_LABEL_GAP,
  PLOT_LABEL_LANE_STEP,
  planPlotLabels,
  plotLabelAnchor,
  type PlotPointInFrame,
} from './plot-labels.js';

/**
 * Two registries and one walk.
 *
 * A layout node is rendered by the layout registry, an element by the element
 * registry; `renderNode` is the only place that decides which one. Neither
 * registry knows a colour or a radius: it asks `style.ts`.
 */

interface RenderContext {
  readonly theme: UiTheme;
  /** True when the parent lays children out along the horizontal axis. */
  readonly inRow: boolean;
  /** Current scene frame; reveal order turns it into a staggered entrance. */
  readonly frame: number;
}

const REVEAL_STEP_FRAMES = 4;
const REVEAL_FRAMES = 6;

/** Fade-and-lift entrance for a node with a `reveal` order. */
function motionStyle(
  node: { readonly reveal?: number },
  context: RenderContext,
): CSSProperties {
  if (node.reveal === undefined) return {};

  const progress = reveal(context.frame, 3 + node.reveal * REVEAL_STEP_FRAMES, REVEAL_FRAMES);

  return {
    opacity: progress,
    transform: `translateY(${String(Math.round((1 - progress) * 12))}px)`,
  };
}

interface ElementRegistry {
  readonly card: (node: TreeCard, context: RenderContext) => ReactElement;
  readonly portal: (node: TreePortal, context: RenderContext) => ReactElement;
  readonly spacer: (node: TreeSpacer, context: RenderContext) => ReactElement;
  readonly selection: (node: TreeSelection, context: RenderContext) => ReactElement;
  readonly text: (node: TreeText, context: RenderContext) => ReactElement;
  readonly badge: (node: TreeBadge, context: RenderContext) => ReactElement;
  readonly icon: (node: TreeIcon, context: RenderContext) => ReactElement;
  readonly line: (node: TreeLine, context: RenderContext) => ReactElement;
  readonly bar: (node: TreeBar, context: RenderContext) => ReactElement;
  readonly plot: (node: TreePlot, context: RenderContext) => ReactElement;
}

interface LayoutRegistry {
  readonly stack: (node: TreeStack, context: RenderContext) => ReactElement;
  readonly row: (node: TreeRow, context: RenderContext) => ReactElement;
  readonly grid: (node: TreeGrid, context: RenderContext) => ReactElement;
  readonly overlay: (node: TreeOverlay, context: RenderContext) => ReactElement;
}

function renderChildren(
  node: { readonly children: readonly TreeNode[] },
  context: RenderContext,
  inRow: boolean,
): ReactElement[] {
  return node.children.map((child, index) => (
    <Fragment key={`${String(index)}-${child.type}`}>
      {renderNode(child, context.theme, inRow, context.frame)}
    </Fragment>
  ));
}

function renderBox(node: LayoutNode, context: RenderContext): ReactElement {
  return (
    <div
      data-tree-box={node.type}
      {...(node.band === undefined ? {} : { 'data-tree-band': node.band })}
      style={{
        ...layoutStyle(node),
        ...sizingStyle(node, context.inRow),
        ...motionStyle(node, context),
      }}
    >
      {renderChildren(node, context, node.type === 'row')}
    </div>
  );
}

const LAYOUTS: LayoutRegistry = {
  stack: renderBox,
  row: renderBox,
  grid: renderBox,
  overlay: renderBox,
};

function iconBox(node: TreeIcon): CSSProperties {
  return node.name === undefined ? emojiStyle(node) : iconStyle(node);
}

const ELEMENTS: ElementRegistry = {
  card: (node, context) => (
    <div
      data-tree-box="card"
      style={{
        ...cardStyle(node, context.theme),
        ...sizingStyle(node, context.inRow),
        ...motionStyle(node, context),
      }}
    >
      {renderChildren(node, context, node.layout === 'row')}
    </div>
  ),
  portal: (node, context) => {
    const styles = portalStyle(node, context.theme);

    return (
      <div
        data-tree-box="portal"
        style={{ ...styles.frame, ...sizingStyle(node, context.inRow) }}
      >
        <div style={styles.bar}>
          <div
            data-tree-text=""
            data-tree-token="caption"
            data-tree-maxlines="1"
            style={styles.title}
          >
            {node.label ?? ''}
          </div>
          <div style={styles.controls} aria-hidden="true">
            <span style={styles.control}>—</span>
            <span style={styles.control}>□</span>
            <span style={styles.control}>✕</span>
          </div>
        </div>
        <div style={styles.body}>{renderChildren(node, context, false)}</div>
      </div>
    );
  },
  spacer: () => <div data-tree-spacer="" style={{ minWidth: 0, minHeight: 0 }} />,
  selection: (node, context) => {
    const styles = selectionStyle(node, context.theme);

    return (
      <div data-tree-selection="" style={styles.box}>
        <span
          data-tree-text=""
          data-tree-token={node.token ?? 'headline'}
          style={styles.label}
        >
          {node.value}
        </span>
        <span style={{ ...styles.handle, top: -4, left: -4 }} aria-hidden="true" />
        <span style={{ ...styles.handle, bottom: -4, right: -4 }} aria-hidden="true" />
      </div>
    );
  },
  text: (node, context) => (
    <div
      data-tree-text=""
      data-tree-token={node.token}
      {...(node.maxLines === undefined ? {} : { 'data-tree-maxlines': String(node.maxLines) })}
      style={{ ...textStyle(node, context.theme), ...motionStyle(node, context) }}
    >
      {node.value}
    </div>
  ),
  badge: (node, context) => (
    <div style={badgeStyle(node, context.theme)}>
      <span data-tree-text="" data-tree-token="caption" data-tree-maxlines="1">
        {node.value}
      </span>
    </div>
  ),
  icon: (node) =>
    node.name === undefined ? (
      <div style={iconBox(node)}>{node.emoji}</div>
    ) : (
      <Img src={assetSrcByKey(node.name)} style={iconBox(node)} />
    ),
  line: (node, context) => <div style={lineStyle(node, context.theme)} />,
  bar: (node, context) => {
    const styles = barStyles(node, context.theme);
    const progress =
      node.reveal === undefined ? 1 : reveal(context.frame, 3 + node.reveal * 8, 10);
    const fill = { ...styles.fill, width: `${String(node.ratio * progress * 100)}%` };

    return (
      <div data-tree-bar="" style={styles.track}>
        <div style={fill} />
        {styles.marker === undefined ? null : <div style={styles.marker} />}
      </div>
    );
  },
  plot: (node, context) => {
    const styles = plotStyles(context.theme);
    const inset = styles.inset;
    const span = 100 - inset * 2;
    const ratio = (value: number, min: number, max: number): number =>
      max === min ? 0.5 : Math.min(1, Math.max(0, (value - min) / (max - min)));
    const position = (value: number, min: number, max: number, invert = false): number => {
      const normalised = ratio(value, min, max);

      return inset + (invert ? 1 - normalised : normalised) * span;
    };
    const format = (value: number, unit: string | undefined): string =>
      `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 10 }).format(value)}${
        unit === undefined ? '' : ` ${unit}`
      }`;

    const inFrame: PlotPointInFrame[] = node.points.map((point) => ({
      x: position(point.x, node.x.min, node.x.max),
      y: position(point.y, node.y.min, node.y.max, true),
    }));
    const labelPlan = planPlotLabels(inFrame, inset);

    return (
      <div data-tree-plot="" style={styles.frame}>
        {node.quadrants === undefined ? null : (
          <>
            <div
              style={{
                ...styles.vertical,
                left: `${String(position(node.quadrants.x, 0, 1))}%`,
              }}
            />
            <div
              style={{
                ...styles.horizontal,
                top: `${String(position(node.quadrants.y, 0, 1, true))}%`,
              }}
            />
          </>
        )}
        {node.points.map((point, index) => {
          const frame = inFrame[index] ?? { x: 50, y: 50 };
          const leftPercent = frame.x;
          const topPercent = frame.y;
          const left = `${String(leftPercent)}%`;
          const top = `${String(topPercent)}%`;
          const placement = labelPlan[index] ?? { side: 'below', lane: 0 };
          const below = placement.side === 'below';
          const offset = PLOT_LABEL_GAP + placement.lane * PLOT_LABEL_LANE_STEP;
          const anchor = plotLabelAnchor(leftPercent);
          const transformX = anchor === 'left' ? '0%' : anchor === 'right' ? '-100%' : '-50%';

          return (
            <Fragment key={point.id}>
              <div style={{ ...styles.point, left, top }} />
              <div
                style={{
                  ...styles.label,
                  left,
                  top: below ? `calc(${top} + ${String(offset)}px)` : `calc(${top} - ${String(offset)}px)`,
                  transform: below
                    ? `translateX(${transformX})`
                    : `translate(${transformX}, -100%)`,
                }}
              >
                {point.label}
              </div>
            </Fragment>
          );
        })}
        <div
          style={{
            ...styles.axisLabel,
            bottom: 8,
            left: '50%',
            transform: 'translateX(-50%)',
          }}
        >
          {node.x.label}
          {node.x.unit === undefined ? '' : `, ${node.x.unit}`}
        </div>
        <div style={{ ...styles.axisLabel, top: 8, left: 8 }}>
          {node.y.label}
          {node.y.unit === undefined ? '' : `, ${node.y.unit}`}
        </div>
        <div style={{ ...styles.axisLabel, bottom: 8, left: 8 }}>
          {format(node.x.min, node.x.unit)}
        </div>
        <div style={{ ...styles.axisLabel, bottom: 8, right: 8 }}>
          {format(node.x.max, node.x.unit)}
        </div>
      </div>
    );
  },
};

export function renderNode(
  node: TreeNode,
  theme: UiTheme,
  inRow = false,
  frame = 0,
): ReactElement {
  const context: RenderContext = { theme, inRow, frame };

  switch (node.type) {
    case 'stack':
      return LAYOUTS.stack(node, context);
    case 'row':
      return LAYOUTS.row(node, context);
    case 'grid':
      return LAYOUTS.grid(node, context);
    case 'overlay':
      return LAYOUTS.overlay(node, context);
    case 'card':
      return ELEMENTS.card(node, context);
    case 'portal':
      return ELEMENTS.portal(node, context);
    case 'spacer':
      return ELEMENTS.spacer(node, context);
    case 'selection':
      return ELEMENTS.selection(node, context);
    case 'text':
      return ELEMENTS.text(node, context);
    case 'badge':
      return ELEMENTS.badge(node, context);
    case 'icon':
      return ELEMENTS.icon(node, context);
    case 'line':
      return ELEMENTS.line(node, context);
    case 'bar':
      return ELEMENTS.bar(node, context);
    case 'plot':
      return ELEMENTS.plot(node, context);
  }
}
