import type { CSSProperties } from 'react';
import type { UiTheme } from '../themes.js';
import { FONT_FAMILY, TYPE_SCALE } from '../typography.js';
import { resolveIconSize } from './schema.js';
import type {
  LayoutNode,
  TreeBadge,
  TreeBar,
  TreeCard,
  TreeColor,
  TreeIcon,
  TreeJustify,
  TreeLine,
  TreeText,
  TreePortal,
  TreeSelection,
} from './schema.js';

/**
 * Element style, in one place.
 *
 * A renderer never decides a colour, a radius, a padding or a font size: it asks
 * this module, and this module reads theme roles and the preset below. Changing
 * the look of every card or badge is one edit here, not a search through TSX.
 */
export const TREE_STYLE = {
  card: {
    /** Theme role behind a plate that names no fill. */
    fill: 'surface',
    radius: 20,
    padding: 0,
    gap: 0,
  },
  badge: {
    paddingY: 8,
    paddingX: 16,
    radius: 999,
    token: 'caption',
    weight: 600,
    tone: 'accent',
  },
  line: {
    thickness: 2,
    radius: 2,
    color: 'muted',
  },
  bar: {
    thickness: 8,
    radius: 4,
    color: 'accent',
  },
  plot: {
    radius: 20,
    point: 18,
    labelSize: 18,
    axisSize: 18,
    inset: 8,
  },
  portal: {
    radius: 16,
    border: 1,
    barHeight: 64,
    barPadding: 20,
    bodyPadding: 16,
    gap: 8,
    labelSize: 22,
    controlSize: 22,
    controlGap: 16,
  },
} as const satisfies Record<string, Record<string, string | number>>;

const JUSTIFY: Record<TreeJustify, CSSProperties['justifyContent']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  between: 'space-between',
};

const ALIGN: Record<NonNullable<LayoutNode['align']>, CSSProperties['alignItems']> = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
};

const TEXT_ALIGN: Record<NonNullable<TreeText['align']>, CSSProperties['textAlign']> = {
  left: 'left',
  center: 'center',
  right: 'right',
  start: 'left',
  end: 'right',
};

export function themeColor(theme: UiTheme, name: TreeColor | undefined, fallback: string): string {
  if (name === undefined) return fallback;
  if (name === 'background') return theme.background;
  return theme[name];
}

export function textStyle(node: TreeText, theme: UiTheme): CSSProperties {
  const scale = TYPE_SCALE[node.token];
  /* Copy is a single line unless the plan explicitly asks for a paragraph:
     a wrapped label hides its own overflow from the measurement. */
  const wraps = node.wrap === true && node.nowrap !== true;

  return {
    fontSize: scale.fontSize,
    lineHeight: scale.lineHeight,
    letterSpacing: scale.letterSpacing,
    fontFamily: FONT_FAMILY,
    fontWeight: node.weight ?? scale.weight,
    color: themeColor(theme, node.color, theme.ink),
    textAlign: TEXT_ALIGN[node.align ?? 'left'],
    whiteSpace: wraps ? 'pre-wrap' : 'nowrap',
    wordBreak: wraps ? 'break-word' : 'normal',
    minWidth: 0,
  };
}

/** Shared box metrics of a layout node or of the inner layout of a card. */
function flowStyle(node: {
  readonly gap?: number;
  readonly padding?: number;
  readonly paddingX?: number;
  readonly paddingY?: number;
  readonly align?: LayoutNode['align'];
  readonly justify?: TreeJustify;
  readonly grow?: number;
  readonly share?: number;
  readonly layout?: 'stack' | 'row';
  readonly band?: 'header' | 'body' | 'footer';
  readonly type: string;
}): CSSProperties {
  const direction = node.type === 'row' || node.layout === 'row' ? 'row' : 'column';
  const paddingY = node.paddingY ?? node.padding ?? 0;
  const paddingX = node.paddingX ?? node.padding ?? 0;

  return {
    display: 'flex',
    flexDirection: direction,
    gap: node.gap ?? 0,
    padding:
      node.paddingX === undefined && node.paddingY === undefined
        ? (node.padding ?? 0)
        : `${String(paddingY)}px ${String(paddingX)}px`,
    justifyContent: JUSTIFY[node.justify ?? 'start'],
    alignItems: ALIGN[node.align ?? (direction === 'row' ? 'center' : 'stretch')],
    flexGrow: node.share ?? node.grow ?? 0,
    ...(node.share === undefined ? {} : { flexBasis: '0%', flexShrink: 1 }),
    /* A band is a share of the frame, never its content: basis 0 keeps the
       3/10/3 split even when a body is taller than the frame, so the overflow
       shows up as text outside the band instead of a pushed-out footer. */
    ...(node.band === undefined ? {} : { flexBasis: '0%', flexShrink: 1 }),
    minWidth: 0,
    minHeight: 0,
    boxSizing: 'border-box',
  };
}

export function layoutStyle(node: LayoutNode): CSSProperties {
  const base = flowStyle(node);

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

  if (node.type === 'grid') {
    return {
      ...base,
      display: 'grid',
      gridTemplateColumns: `repeat(${String(node.columns ?? 2)}, minmax(0, 1fr))`,
      ...(node.rows === undefined
        ? {}
        : { gridTemplateRows: `repeat(${String(node.rows)}, minmax(0, 1fr))` }),
      alignItems: ALIGN[node.align ?? 'stretch'],
    };
  }

  return base;
}

export function cardStyle(node: TreeCard, theme: UiTheme): CSSProperties {
  return {
    ...flowStyle({ ...node, layout: node.layout ?? 'stack' }),
    gap: node.gap ?? TREE_STYLE.card.gap,
    padding: `${String(node.paddingY ?? node.padding ?? TREE_STYLE.card.padding)}px ${String(
      node.paddingX ?? node.padding ?? TREE_STYLE.card.padding,
    )}px`,
    background:
      node.fill === 'none'
        ? 'transparent'
        : themeColor(theme, node.fill, theme[TREE_STYLE.card.fill]),
    borderRadius: node.radius ?? TREE_STYLE.card.radius,
    ...(node.border === true ? { border: `1px solid ${theme.border}` } : {}),
    ...(node.marker === 'start' ? { borderLeft: `4px solid ${theme.accent}` } : {}),
    ...(node.marker === 'end' ? { borderRight: `4px solid ${theme.accent}` } : {}),
  };
}

export interface SelectionStyles {
  readonly box: CSSProperties;
  readonly label: CSSProperties;
  readonly handle: CSSProperties;
}

/** A selected phrase: translucent accent plate, accent edges and two range handles. */
export function selectionStyle(node: TreeSelection, theme: UiTheme): SelectionStyles {
  const token = node.token ?? 'headline';
  const scale = TYPE_SCALE[token];
  const accentRgb = hexToRgb(theme.accent);

  return {
    box: {
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      alignSelf: 'flex-start',
      padding: '8px 24px',
      background: `rgba(${String(accentRgb.r)}, ${String(accentRgb.g)}, ${String(accentRgb.b)}, 0.22)`,
      borderLeft: `4px solid ${theme.accent}`,
      borderRight: `4px solid ${theme.accent}`,
      boxSizing: 'border-box',
      maxWidth: '100%',
    },
    label: {
      fontSize: scale.fontSize,
      lineHeight: Math.max(scale.lineHeight, 1.34),
      letterSpacing: scale.letterSpacing,
      fontFamily: FONT_FAMILY,
      fontWeight: 800,
      color: theme.ink,
      whiteSpace: 'normal',
      overflowWrap: 'anywhere',
    },
    handle: {
      position: 'absolute',
      width: 20,
      height: 20,
      borderRadius: 999,
      background: theme.accent,
      boxShadow: `0 0 0 3px ${theme.background}`,
    },
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const value = hex.replace('#', '');
  return {
    r: Number.parseInt(value.slice(0, 2), 16),
    g: Number.parseInt(value.slice(2, 4), 16),
    b: Number.parseInt(value.slice(4, 6), 16),
  };
}

export interface PortalStyles {
  readonly frame: CSSProperties;
  readonly bar: CSSProperties;
  readonly title: CSSProperties;
  readonly controls: CSSProperties;
  readonly control: CSSProperties;
  readonly body: CSSProperties;
}

/**
 * Window chrome: a title bar with the label and three window controls, a body
 * that hosts any content (photo, video, article, form). It reads as a working
 * window, not as a placeholder: solid surface, thin border, no dashed outline.
 */
export function portalStyle(node: TreePortal, theme: UiTheme): PortalStyles {
  const {
    radius,
    border,
    barHeight,
    barPadding,
    bodyPadding,
    gap,
    labelSize,
    controlSize,
    controlGap,
  } = TREE_STYLE.portal;
  const line = `${String(border)}px solid ${theme.border}`;

  return {
    frame: {
      display: 'flex',
      flexDirection: 'column',
      background: theme.surface,
      border: line,
      borderRadius: radius,
      boxSizing: 'border-box',
      minWidth: 0,
      overflow: 'hidden',
    },
    bar: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexShrink: 0,
      height: barHeight,
      padding: `0 ${String(barPadding)}px`,
      background: theme.skeleton,
      borderBottom: line,
    },
    title: {
      fontSize: labelSize,
      lineHeight: 1.2,
      fontFamily: FONT_FAMILY,
      fontWeight: 600,
      color: theme.surfaceInk,
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis',
      minWidth: 0,
    },
    controls: {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      gap: controlGap,
      color: theme.muted,
      flexShrink: 0,
    },
    control: {
      fontSize: controlSize,
      lineHeight: 1,
      fontFamily: FONT_FAMILY,
    },
    body: {
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      flexGrow: 1,
      minHeight: 0,
      minWidth: 0,
      gap: node.gap ?? gap,
      padding: node.padding ?? bodyPadding,
      ...(node.shrink === undefined ? {} : { zoom: node.shrink }),
    },
  };
}

export function badgeStyle(node: TreeBadge, theme: UiTheme): CSSProperties {
  const tone = node.tone ?? TREE_STYLE.badge.tone;
  const scale = TYPE_SCALE[TREE_STYLE.badge.token];

  return {
    alignSelf: 'flex-start',
    padding: `${String(TREE_STYLE.badge.paddingY)}px ${String(TREE_STYLE.badge.paddingX)}px`,
    borderRadius: TREE_STYLE.badge.radius,
    background: tone === 'surface' ? theme.surface : theme.accent,
    color: tone === 'surface' ? theme.ink : theme.accentInk,
    fontSize: scale.fontSize,
    fontFamily: FONT_FAMILY,
    fontWeight: TREE_STYLE.badge.weight,
    boxSizing: 'border-box',
    wordBreak: 'break-word',
    maxWidth: '100%',
  };
}

export function iconStyle(node: TreeIcon): CSSProperties {
  const size = resolveIconSize(node.size);

  return {
    width: size,
    height: size,
    objectFit: 'contain',
    flexShrink: 0,
  };
}

export function emojiStyle(node: TreeIcon): CSSProperties {
  const size = resolveIconSize(node.size);

  return {
    fontSize: size,
    /* Emoji fonts paint a taller glyph box than 1em; 1.12 keeps it inside the node. */
    lineHeight: 1.12,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  };
}

export function lineStyle(node: TreeLine, theme: UiTheme): CSSProperties {
  const thickness = node.thickness ?? TREE_STYLE.line.thickness;
  const background = themeColor(theme, node.color, theme[TREE_STYLE.line.color]);

  if (node.axis === 'y') {
    return {
      width: thickness,
      height: '100%',
      alignSelf: 'stretch',
      background,
      borderRadius: TREE_STYLE.line.radius,
      flexShrink: 0,
    };
  }

  return {
    height: thickness,
    width: '100%',
    background,
    borderRadius: TREE_STYLE.line.radius,
    flexShrink: 0,
  };
}

export interface BarStyles {
  readonly track: CSSProperties;
  readonly fill: CSSProperties;
  readonly marker?: CSSProperties;
}

/** A proportional bar: track, fill to `ratio`, optional reference marker. */
export function barStyles(node: TreeBar, theme: UiTheme): BarStyles {
  const thickness = node.thickness ?? TREE_STYLE.bar.thickness;
  const radius = TREE_STYLE.bar.radius;

  return {
    track: {
      position: 'relative',
      width: '100%',
      height: thickness,
      background: theme.skeleton,
      borderRadius: radius,
      flexShrink: 0,
    },
    fill: {
      width: `${String(node.ratio * 100)}%`,
      height: '100%',
      background: themeColor(theme, node.color, theme[TREE_STYLE.bar.color]),
      borderRadius: radius,
    },
    ...(node.referenceRatio === undefined
      ? {}
      : {
          marker: {
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${String(node.referenceRatio * 100)}%`,
            width: 2,
            background: theme.ink,
            opacity: 0.9,
            transform: 'translateX(-50%)',
          },
        }),
  };
}

export interface PlotStyles {
  readonly frame: CSSProperties;
  readonly axisLabel: CSSProperties;
  readonly point: CSSProperties;
  readonly label: CSSProperties;
  readonly vertical: CSSProperties;
  readonly horizontal: CSSProperties;
  /** Percent inset so points at min/max are not clipped by the frame. */
  readonly inset: number;
}

/** A two-axis plot frame; point positions are computed from the data ratios. */
export function plotStyles(theme: UiTheme): PlotStyles {
  const { radius, point, labelSize, axisSize, inset } = TREE_STYLE.plot;

  return {
    inset,
    frame: {
      position: 'relative',
      width: '100%',
      aspectRatio: '1 / 1',
      background: theme.surface,
      border: `1px solid ${theme.border}`,
      borderRadius: radius,
      overflow: 'hidden',
      boxSizing: 'border-box',
    },
    axisLabel: {
      position: 'absolute',
      color: theme.muted,
      fontSize: axisSize,
      fontFamily: FONT_FAMILY,
      fontWeight: 500,
      background: theme.background,
      padding: '2px 6px',
      borderRadius: 6,
    },
    point: {
      position: 'absolute',
      width: point,
      height: point,
      borderRadius: 999,
      background: theme.accent,
      transform: 'translate(-50%, -50%)',
      zIndex: 2,
    },
    label: {
      position: 'absolute',
      color: theme.ink,
      fontSize: labelSize,
      fontFamily: FONT_FAMILY,
      fontWeight: 500,
      background: theme.background,
      padding: '2px 6px',
      borderRadius: 6,
      whiteSpace: 'nowrap',
      transform: 'translateX(-50%)',
      zIndex: 3,
    },
    vertical: {
      position: 'absolute',
      top: 0,
      bottom: 0,
      width: 1,
      background: theme.border,
    },
    horizontal: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: 1,
      background: theme.border,
    },
  };
}

/** The stage the tree is painted on; it carries no visual decision. */
export const TREE_ROOT_STYLE: CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
};

/** Size along the parent's axis: `fit` by content, `fill` all available. */
export function sizingStyle(
  node: { width?: 'fit' | 'fill'; maxWidth?: number; grow?: number; shrink?: number },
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
    if (node.grow !== undefined) style.flexGrow = node.grow;
    if (node.width === 'fit') style.alignSelf = 'flex-start';
    if (node.width === 'fill') style.alignSelf = 'stretch';
  }

  /* A natural-size form inside a smaller zone must overflow visibly, not be
     squeezed: squeezing turns a capacity problem into clipped text. */
  if (node.shrink !== undefined) style.flexShrink = node.shrink;

  return style;
}

/** Capabilities a preset provides; a composition may not ask for more than this. */
export type SideAffordance = 'position' | 'label';
export type SpeakerAffordance = 'fill' | 'marker';

export interface TreePreset {
  readonly id: string;
  /** `true` paints a plate; `false` keeps the layout and drops the fill. */
  readonly plate: boolean;
  readonly radius: number;
  readonly padding: number;
  readonly gap: number;
  readonly density: 'compact' | 'comfortable';
  readonly sideAffordances: readonly SideAffordance[];
  /** How the preset shows the highlighted participant; authorship is not emphasis. */
  readonly speakerAffordances: readonly SpeakerAffordance[];
}

/**
 * Named presets: style is data. A preset may change how a marker looks, never
 * whether the marker exists. The composition validator checks capabilities
 * before anything is built.
 */
export const TREE_PRESETS = {
  bubble: {
    id: 'bubble',
    plate: true,
    radius: 16,
    padding: 12,
    gap: 8,
    density: 'comfortable',
    sideAffordances: ['position', 'label'],
    speakerAffordances: ['fill'],
  },
  plain: {
    id: 'plain',
    plate: false,
    radius: 0,
    padding: 4,
    gap: 8,
    density: 'comfortable',
    sideAffordances: ['label', 'position'],
    speakerAffordances: ['marker'],
  },
  card: {
    id: 'card',
    plate: true,
    radius: 8,
    padding: 16,
    gap: 8,
    density: 'compact',
    sideAffordances: ['label', 'position'],
    speakerAffordances: ['fill'],
  },
} as const satisfies Record<string, TreePreset>;

export type TreePresetId = keyof typeof TREE_PRESETS;
