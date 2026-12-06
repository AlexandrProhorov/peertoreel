import type { ReactElement } from 'react';
import type { UiTheme } from '../themes.js';
import { anchorJustify, type FrameAnchor } from './anchor.js';
import { renderNode } from './registry.js';
import type { TreeNode } from './schema.js';
import { TREE_ROOT_STYLE } from './style.js';

/**
 * The tree scene: a full-frame stage around the tree.
 *
 * The walk itself lives in `registry.tsx` — layouts render layout nodes,
 * elements render elements, and style comes from `style.ts`. The anchor decides
 * where the rebuilt block sits: a relation never pins itself to the top.
 */
export function TreeScene({
  tree,
  theme,
  anchor = 'auto',
}: {
  readonly tree: TreeNode;
  readonly theme: UiTheme;
  readonly anchor?: FrameAnchor;
}): ReactElement {
  const justify = anchorJustify(anchor);
  const rooted: TreeNode =
    tree.type === 'stack' && justify !== null
      ? { ...tree, justify, grow: tree.grow ?? 1 }
      : tree;

  return (
    <div data-tree-root="" data-ui-device="tree" data-anchor={anchor} style={TREE_ROOT_STYLE}>
      {renderNode(rooted, theme)}
    </div>
  );
}
