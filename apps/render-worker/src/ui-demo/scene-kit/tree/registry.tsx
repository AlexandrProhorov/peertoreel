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
  TreeRow,
  TreeStack,
  TreeText,
  TreeNode,
} from './schema.js';
import {
  badgeStyle,
  barStyles,
  cardStyle,
  emojiStyle,
  iconStyle,
  layoutStyle,
  lineStyle,
  sizingStyle,
  textStyle,
} from './style.js';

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
}

interface ElementRegistry {
  readonly card: (node: TreeCard, context: RenderContext) => ReactElement;
  readonly text: (node: TreeText, context: RenderContext) => ReactElement;
  readonly badge: (node: TreeBadge, context: RenderContext) => ReactElement;
  readonly icon: (node: TreeIcon, context: RenderContext) => ReactElement;
  readonly line: (node: TreeLine, context: RenderContext) => ReactElement;
  readonly bar: (node: TreeBar, context: RenderContext) => ReactElement;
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
      {renderNode(child, context.theme, inRow)}
    </Fragment>
  ));
}

function renderBox(node: LayoutNode, context: RenderContext): ReactElement {
  return (
    <div
      data-tree-box={node.type}
      style={{ ...layoutStyle(node), ...sizingStyle(node, context.inRow) }}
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
      style={{ ...cardStyle(node, context.theme), ...sizingStyle(node, context.inRow) }}
    >
      {renderChildren(node, context, node.layout === 'row')}
    </div>
  ),
  text: (node, context) => (
    <div
      data-tree-text=""
      data-tree-token={node.token}
      {...(node.maxLines === undefined ? {} : { 'data-tree-maxlines': String(node.maxLines) })}
      style={textStyle(node, context.theme)}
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

    return (
      <div data-tree-bar="" style={styles.track}>
        <div style={styles.fill} />
        {styles.marker === undefined ? null : <div style={styles.marker} />}
      </div>
    );
  },
};

export function renderNode(node: TreeNode, theme: UiTheme, inRow = false): ReactElement {
  const context: RenderContext = { theme, inRow };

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
  }
}
