import type { UiTheme } from '../themes.js';
import type { TreeNode, TreeColor } from './schema.js';

/**
 * Two opposite authoring mistakes make content disappear, and both are decided
 * by contrast instead of taste:
 *
 * 1. A plate painted in the same colour as its parent (a `background` card on
 *    the page background, a `surface` card on a `surface` screen).
 * 2. Copy whose ink matches the plate behind it (`accentInk` on a dark surface).
 *
 * The renderer bumps a plate one step and repaints near-invisible copy with the
 * role that actually reads on its background. `none` plates and readable pairs
 * stay untouched.
 */

const MIN_CONTRAST = 2;

function luminance(hex: string): number {
  const value = hex.replace('#', '');
  const parts = [0, 2, 4].map((offset) => parseInt(value.slice(offset, offset + 2), 16) / 255);
  const linear = parts.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const [r = 0, g = 0, b = 0] = linear;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  const hi = Math.max(first, second);
  const lo = Math.min(first, second);
  return (hi + 0.05) / (lo + 0.05);
}

export function bumpFill(role: TreeColor): TreeColor {
  if (role === 'background') return 'surface';
  if (role === 'surface') return 'background';
  if (role === 'accent') return 'accentInk';
  return role;
}

/** The role that reads on this background; the current one when it already does. */
export function readableInk(role: TreeColor, background: string, theme: UiTheme): TreeColor {
  if (contrast(theme[role], background) >= MIN_CONTRAST) return role;
  const backgroundIsAccent = background.toLowerCase() === theme.accent.toLowerCase();
  const backgroundIsAccentInk = background.toLowerCase() === theme.accentInk.toLowerCase();
  if (backgroundIsAccent) return 'accentInk';
  if (backgroundIsAccentInk) return 'accent';
  return 'ink';
}

export function normalizeFills(node: TreeNode, theme: UiTheme, inherited: string): TreeNode {
  if (node.type === 'card') {
    const fill = node.fill;
    const resolved: typeof node =
      fill === undefined || fill === 'none'
        ? node
        : theme[fill].toLowerCase() === inherited.toLowerCase()
          ? { ...node, fill: bumpFill(fill) }
          : node;
    const own = resolved.fill === undefined || resolved.fill === 'none' ? inherited : theme[resolved.fill];
    return { ...resolved, children: resolved.children.map((child) => normalizeFills(child, theme, own)) };
  }

  if (node.type === 'text') {
    const current = node.color ?? 'ink';
    const fixed = readableInk(current, inherited, theme);
    return fixed === current ? node : { ...node, color: fixed };
  }

  if (node.type !== 'stack' && node.type !== 'row' && node.type !== 'grid' && node.type !== 'portal' && node.type !== 'overlay') {
    return node;
  }

  return { ...node, children: node.children.map((child) => normalizeFills(child, theme, inherited)) };
}
