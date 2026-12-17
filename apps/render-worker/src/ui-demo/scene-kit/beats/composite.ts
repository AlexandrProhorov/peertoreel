import { ASSET_KEYS } from '../../assets.js';
import type { CompositeNode } from '@peertoreel/contracts';
import { badge, card, emojiIcon, grid, icon, line, row, spacer, stack, text } from '../frames/blocks.js';
import type { TreeOverlay, TreeNode } from '../tree/schema.js';

/** Curated emoji set verified against the bundled font/rendering; no exotic glyphs. */
export const SAFE_ICON_EMOJIS = [
  '💡',
  '🔍',
  '🤖',
  '🧩',
  '✅',
  '📄',
  '🔑',
  '🌿',
  '🛡️',
  '⚙️',
  '🔔',
  '🔒',
  '🧾',
  '📝',
  '💬',
  '↔️',
  '→',
  '🚀',
] as const;

function normalizeEmoji(value: string): string {
  return value.replace(/\uFE0F/gu, '');
}

const SAFE_EMOJI_NORMALIZED = new Set(SAFE_ICON_EMOJIS.map(normalizeEmoji));

export function invalidIcons(icons: readonly string[]): string[] {
  return icons.filter((icon) => {
    if ((ASSET_KEYS as readonly string[]).includes(icon)) return false;
    return !SAFE_EMOJI_NORMALIZED.has(normalizeEmoji(icon));
  });
}

/** Compile a plan-level composite blueprint into the existing tree vocabulary. */
export function compileCompositeNode(node: CompositeNode): TreeNode {
  switch (node.type) {
    case 'stack':
      return stack(node.children.map(compileCompositeNode), {
        ...(node.gap === undefined ? {} : { gap: node.gap }),
        ...(node.align === undefined ? {} : { align: node.align }),
        ...(node.justify === undefined ? {} : { justify: node.justify }),
        ...(node.padding === undefined ? {} : { padding: node.padding }),
        ...(node.paddingX === undefined ? {} : { paddingX: node.paddingX }),
        ...(node.paddingY === undefined ? {} : { paddingY: node.paddingY }),
        ...(node.grow === undefined ? {} : { grow: node.grow }),
        ...(node.share === undefined ? {} : { share: node.share }),
        ...(node.width === undefined ? {} : { width: node.width }),
        ...(node.maxWidth === undefined ? {} : { maxWidth: node.maxWidth }),
      });
    case 'row':
      return row(node.children.map(compileCompositeNode), {
        ...(node.gap === undefined ? {} : { gap: node.gap }),
        ...(node.align === undefined ? {} : { align: node.align }),
        ...(node.justify === undefined ? {} : { justify: node.justify }),
        ...(node.padding === undefined ? {} : { padding: node.padding }),
        ...(node.paddingX === undefined ? {} : { paddingX: node.paddingX }),
        ...(node.paddingY === undefined ? {} : { paddingY: node.paddingY }),
        ...(node.grow === undefined ? {} : { grow: node.grow }),
        ...(node.share === undefined ? {} : { share: node.share }),
        ...(node.width === undefined ? {} : { width: node.width }),
        ...(node.maxWidth === undefined ? {} : { maxWidth: node.maxWidth }),
      });
    case 'grid':
      return grid(node.children.map(compileCompositeNode), {
        ...(node.gap === undefined ? {} : { gap: node.gap }),
        ...(node.align === undefined ? {} : { align: node.align }),
        ...(node.justify === undefined ? {} : { justify: node.justify }),
        ...(node.padding === undefined ? {} : { padding: node.padding }),
        ...(node.paddingX === undefined ? {} : { paddingX: node.paddingX }),
        ...(node.paddingY === undefined ? {} : { paddingY: node.paddingY }),
        ...(node.grow === undefined ? {} : { grow: node.grow }),
        ...(node.share === undefined ? {} : { share: node.share }),
        ...(node.width === undefined ? {} : { width: node.width }),
        ...(node.maxWidth === undefined ? {} : { maxWidth: node.maxWidth }),
        ...(node.columns === undefined ? {} : { columns: node.columns }),
        ...(node.rows === undefined ? {} : { rows: node.rows }),
      });
    case 'overlay': {
      const overlay: TreeOverlay = {
        type: 'overlay',
        children: node.children.map(compileCompositeNode),
        ...(node.place === undefined ? {} : { place: node.place }),
        ...(node.gap === undefined ? {} : { gap: node.gap }),
        ...(node.align === undefined ? {} : { align: node.align }),
        ...(node.justify === undefined ? {} : { justify: node.justify }),
        ...(node.padding === undefined ? {} : { padding: node.padding }),
        ...(node.paddingX === undefined ? {} : { paddingX: node.paddingX }),
        ...(node.paddingY === undefined ? {} : { paddingY: node.paddingY }),
        ...(node.grow === undefined ? {} : { grow: node.grow }),
        ...(node.share === undefined ? {} : { share: node.share }),
        ...(node.width === undefined ? {} : { width: node.width }),
        ...(node.maxWidth === undefined ? {} : { maxWidth: node.maxWidth }),
      };
      return overlay;
    }
    case 'card':
      return card(node.children.map(compileCompositeNode), {
        ...(node.layout === undefined ? {} : { layout: node.layout }),
        ...(node.fill === undefined ? {} : { fill: node.fill }),
        ...(node.border === undefined ? {} : { border: node.border }),
        ...(node.radius === undefined ? {} : { radius: node.radius }),
        ...(node.gap === undefined ? {} : { gap: node.gap }),
        ...(node.align === undefined ? {} : { align: node.align }),
        ...(node.justify === undefined ? {} : { justify: node.justify }),
        ...(node.padding === undefined ? {} : { padding: node.padding }),
        ...(node.paddingX === undefined ? {} : { paddingX: node.paddingX }),
        ...(node.paddingY === undefined ? {} : { paddingY: node.paddingY }),
        ...(node.grow === undefined ? {} : { grow: node.grow }),
        ...(node.width === undefined ? {} : { width: node.width }),
        ...(node.maxWidth === undefined ? {} : { maxWidth: node.maxWidth }),
      });
    case 'text':
      return text(node.value, node.token, {
        ...(node.weight === undefined ? {} : { weight: node.weight }),
        ...(node.color === undefined ? {} : { color: node.color }),
        ...(node.align === undefined ? {} : { align: node.align }),
        ...(node.maxLines === undefined ? {} : { maxLines: node.maxLines }),
        ...(node.wrap === undefined ? {} : { wrap: node.wrap }),
      });
    case 'badge':
      return badge(node.value, node.tone);
    case 'icon':
      if (node.name !== undefined && (ASSET_KEYS as readonly string[]).includes(node.name)) {
        return icon(node.name as (typeof ASSET_KEYS)[number], node.size);
      }
      if (node.name !== undefined && SAFE_EMOJI_NORMALIZED.has(normalizeEmoji(node.name))) {
        return emojiIcon(node.name, node.size);
      }
      if (node.emoji !== undefined) return emojiIcon(node.emoji, node.size);
      throw new Error(`composite icon has unknown asset "${node.name ?? ''}" and no emoji`);
    case 'line':
      return line({
        ...(node.color === undefined ? {} : { color: node.color }),
        ...(node.thickness === undefined ? {} : { thickness: node.thickness }),
        ...(node.axis === undefined ? {} : { axis: node.axis }),
      });
    case 'spacer':
      return spacer();
  }
}

/** Structural signature of a composite (shape + primitive roles, no text). */
export function compositeSignature(node: CompositeNode): string {
  switch (node.type) {
    case 'text':
      return `t:${node.token}`;
    case 'badge':
      return 'badge';
    case 'icon':
      return 'icon';
    case 'line':
      return 'line';
    case 'spacer':
      return 'gap';
    default: {
      const props = `${node.type}${node.type === 'grid' ? `:${String(node.columns ?? '?')}x${String(node.rows ?? '?')}` : ''}`;
      const kids = node.children.map(compositeSignature).join('+');
      return `${props}[${kids}]`;
    }
  }
}

function iconsOf(icon: { name?: string; emoji?: string }, out: string[]): void {
  if (icon.name !== undefined) out.push(icon.name);
  if (icon.emoji !== undefined) out.push(icon.emoji);
}

/** Icons/emoji authored inside a composite blueprint, in traversal order. */
export function compositeIconList(node: CompositeNode, out: string[] = []): string[] {
  if (node.type === 'icon') {
    iconsOf(node, out);
    return out;
  }
  if ('children' in node) {
    for (const child of node.children) compositeIconList(child, out);
  }
  return out;
}

/** Icons/emoji authored inside a composite blueprint. */
export function collectCompositeIcons(node: CompositeNode, out = new Set<string>()): Set<string> {
  for (const icon of compositeIconList(node)) out.add(icon);
  return out;
}

/** Icons/emoji already rendered inside a resolved tree, in traversal order. */
export function treeIconList(node: TreeNode, out: string[] = []): string[] {
  if (node.type === 'icon') {
    iconsOf(node, out);
    return out;
  }
  if ('children' in node) {
    for (const child of node.children) treeIconList(child, out);
  }
  return out;
}

/** Icons/emoji already rendered inside a resolved tree. */
export function collectTreeIcons(node: TreeNode, out = new Set<string>()): Set<string> {
  for (const icon of treeIconList(node)) out.add(icon);
  return out;
}

export function duplicateIcons(icons: readonly string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const icon of icons) {
    if (seen.has(icon)) repeated.add(icon);
    seen.add(icon);
  }
  return [...repeated];
}
