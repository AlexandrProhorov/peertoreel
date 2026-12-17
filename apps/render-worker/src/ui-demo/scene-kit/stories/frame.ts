import { spacer, stack, text } from '../frames/blocks.js';
import type { TreeNode } from '../tree/schema.js';

/**
 * The frame: thesis + body + footer, split by proportion, not stretched.
 *
 * The body gets ~62.5% of the content height (3/10/3, close to the golden
 * section). The body may hold one form or several zones; the frame does not
 * care — it only owns the three bands and their weights.
 */

export const caption = (value: string): TreeNode =>
  text(value, 'caption', { color: 'muted', align: 'center', maxLines: 2 });

export const buildFrame = (
  frameTitle: string | undefined,
  body: TreeNode,
  footer: string | undefined,
): TreeNode =>
  stack(
    [
      stack(
        [frameTitle === undefined ? spacer() : text(frameTitle, 'headline', { maxLines: 2 })],
        { grow: 3, width: 'fill', justify: 'start', band: 'header' },
      ),
      stack([body], { grow: 10, width: 'fill', justify: 'center', align: 'center', band: 'body' }),
      stack(
        [footer === undefined ? spacer() : caption(footer)],
        { grow: 3, width: 'fill', justify: 'end', band: 'footer' },
      ),
    ],
    { grow: 1, width: 'fill', padding: 32, gap: 16 },
  );
