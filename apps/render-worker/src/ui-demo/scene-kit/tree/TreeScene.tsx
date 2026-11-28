import { Img } from 'remotion';
import type { CSSProperties, ReactElement } from 'react';
import { assetSrcByKey } from '../../asset-src.js';
import type { UiTheme } from '../themes.js';
import { FONT_FAMILY, TYPE_SCALE, type TypeToken } from '../typography.js';
import type { TreeNode, TreeContainer, TreeText } from './schema.js';

/**
 * The tree renderer: containers lay children out in flow, so siblings cannot
 * overlap. The only layered node is `overlay`, and its place is explicit.
 */

const JUSTIFY: Record<NonNullable<TreeContainer['justify']>, CSSProperties['justifyContent']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

const ALIGN: Record<NonNullable<TreeContainer['align']>, CSSProperties['alignItems']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};

type ColorName = NonNullable<TreeText['color']> | NonNullable<TreeContainer['fill']>;

function color(theme: UiTheme, name: ColorName | undefined, fallback: string): string {
  if (name === undefined) return fallback;
  if (name === 'background') return theme.background;
  return theme[name];
}

function textStyle(node: TreeText, theme: UiTheme): CSSProperties {
  const scale = TYPE_SCALE[node.token as TypeToken];
  const align =
    node.align === 'start' ? 'left' : node.align === 'end' ? 'right' : (node.align ?? 'left');
  return {
    fontSize: scale.fontSize,
    lineHeight: scale.lineHeight,
    letterSpacing: scale.letterSpacing,
    fontFamily: FONT_FAMILY,
    fontWeight: scale.weight,
    color: color(theme, node.color, theme.ink),
    textAlign: align,
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    minWidth: 0,
  };
}

function containerStyle(node: TreeContainer, theme: UiTheme): CSSProperties {
  const base: CSSProperties = {
    display: 'flex',
    flexDirection: node.type === 'row' ? 'row' : 'column',
    gap: node.gap ?? 0,
    padding: node.padding ?? 0,
    justifyContent: JUSTIFY[node.justify ?? 'start'],
    alignItems: node.type === 'row' ? ALIGN[node.align ?? 'center'] : ALIGN[node.align ?? 'stretch'],
    flexGrow: node.grow ?? 0,
    minWidth: 0,
    minHeight: 0,
    boxSizing: 'border-box',
  };

  if (node.type === 'card') {
    return {
      ...base,
      background: color(theme, node.fill, theme.surface),
      borderRadius: node.radius ?? 20,
    };
  }

  if (node.type === 'overlay') {
    const place = node.place ?? 'bottom';
    return {
      ...base,
      position: 'absolute',
      left: 0,
      right: 0,
      zIndex: 10,
      ...(place === 'top' ? { top: 0 } : {}),
      ...(place === 'bottom' ? { bottom: 0 } : {}),
      ...(place === 'center' ? { top: '50%', transform: 'translateY(-50%)' } : {}),
    };
  }

  return base;
}

function sizing(
  node: { width?: 'fit' | 'fill'; maxWidth?: number; grow?: number },
  inRow: boolean,
): CSSProperties {
  const style: CSSProperties = {};
  if (node.maxWidth !== undefined) style.maxWidth = `${String(node.maxWidth)}%`;
  if (inRow) {
    style.minWidth = 0;
    if (node.width === 'fit') {
      style.flexGrow = node.grow ?? 0;
      style.flexShrink = 1;
      style.flexBasis = 'auto';
    }
    if (node.width === 'fill') {
      style.flexGrow = node.grow ?? 1;
      style.flexShrink = 1;
      style.flexBasis = '0%';
    }
    if (node.width === undefined && node.grow !== undefined) style.flexGrow = node.grow;
  } else {
    if (node.width === 'fit') style.alignSelf = 'flex-start';
    if (node.width === 'fill') style.alignSelf = 'stretch';
  }
  return style;
}

function Node({
  node,
  theme,
  inRow = false,
}: {
  readonly node: TreeNode;
  readonly theme: UiTheme;
  readonly inRow?: boolean;
}): ReactElement {
  switch (node.type) {
    case 'text':
      return (
        <div
          data-tree-text=""
          data-tree-token={node.token}
          {...(node.maxLines === undefined ? {} : { 'data-tree-maxlines': String(node.maxLines) })}
          style={textStyle(node, theme)}
        >
          {node.value}
        </div>      );
    case 'icon':
      if (node.name !== undefined) {
        return (
          <Img
            src={assetSrcByKey(node.name)}
            style={{
              width: node.size,
              height: node.size,
              objectFit: 'contain',
              flexShrink: 0,
            }}
          />
        );
      }
      return (
        <div
          style={{
            fontSize: node.size,
            lineHeight: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {node.emoji}
        </div>
      );
    case 'line':
      return (
        <div
          style={{
            height: node.thickness ?? 2,
            width: '100%',
            background: color(theme, node.color, theme.muted),
            borderRadius: 2,
            flexShrink: 0,
          }}
        />
      );
    case 'pill': {
      return (
        <div
          style={{
            alignSelf: 'flex-start',
            padding: '8px 16px',
            borderRadius: 999,
            background: node.tone === 'surface' ? theme.surface : theme.accent,
            color: node.tone === 'surface' ? theme.ink : theme.accentInk,
            fontSize: TYPE_SCALE.caption.fontSize,
            fontFamily: FONT_FAMILY,
            fontWeight: 600,
            boxSizing: 'border-box',
            wordBreak: 'break-word',
            maxWidth: '100%',
          }}
        >
          <span data-tree-text="" data-tree-token="caption" data-tree-maxlines="1">
            {node.value}
          </span>
        </div>
      );
    }
    default:
      return (
        <div
          data-tree-box={node.type}
          style={{ ...containerStyle(node, theme), ...sizing(node, inRow) }}
        >
          {node.children.map((child, index) => (
            <Node
              key={`${String(index)}-${child.type}`}
              node={child}
              theme={theme}
              inRow={node.type === 'row'}
            />
          ))}
        </div>
      );
  }
}

export function TreeScene({
  tree,
  theme,
}: {
  readonly tree: TreeNode;
  readonly theme: UiTheme;
}): ReactElement {
  return (
    <div
      data-tree-root=""
      data-ui-device="tree"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Node node={tree} theme={theme} />
    </div>
  );
}
