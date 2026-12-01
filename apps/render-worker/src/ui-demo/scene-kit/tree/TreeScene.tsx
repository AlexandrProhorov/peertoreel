import type { ReactElement } from 'react';
import type { UiTheme } from '../themes.js';
import { renderNode } from './registry.js';
import type { TreeNode } from './schema.js';
import { TREE_ROOT_STYLE } from './style.js';

/**
 * The tree scene: a full-frame stage around the tree.
 *
 * The walk itself lives in `registry.tsx` — layouts render layout nodes,
 * elements render elements, and style comes from `style.ts`.
 */
export function TreeScene({
  tree,
  theme,
}: {
  readonly tree: TreeNode;
  readonly theme: UiTheme;
}): ReactElement {
  return (
    <div data-tree-root="" data-ui-device="tree" style={TREE_ROOT_STYLE}>
      {renderNode(tree, theme)}
    </div>
  );
}
