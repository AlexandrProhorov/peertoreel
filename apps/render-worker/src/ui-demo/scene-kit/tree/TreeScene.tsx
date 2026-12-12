import type { ReactElement } from 'react';
import { useCurrentFrame } from 'remotion';
import type { UiTheme } from '../themes.js';
import { anchorJustify, type FrameAnchor } from './anchor.js';
import { normalizeFills } from './normalize.js';
import { SCALE_WIDTH, alignSelf, type FrameAlign, type FrameScale } from './placement.js';
import { renderNode } from './registry.js';
import type { TreeNode } from './schema.js';
import { TREE_ROOT_STYLE } from './style.js';

/**
 * The tree scene: a full-frame stage around the tree.
 *
 * The walk itself lives in `registry.tsx` — layouts render layout nodes,
 * elements render elements, and style comes from `style.ts`. The frame decides
 * where the block sits (anchor), how wide it is (scale) and where horizontally
 * (align); the tree never pins itself.
 */
export function TreeScene({
  tree,
  theme,
  anchor = 'auto',
  scale = 'full',
  zoom = 1,
  align = 'start',
}: {
  readonly tree: TreeNode;
  readonly theme: UiTheme;
  readonly anchor?: FrameAnchor;
  readonly scale?: FrameScale;
  readonly zoom?: number;
  readonly align?: FrameAlign;
}): ReactElement {
  const justify = anchorJustify(anchor);
  const frame = useCurrentFrame();

  return (
    <div
      data-tree-root=""
      data-ui-device="tree"
      data-anchor={anchor}
      data-placement={`${scale}/${align}`}
      style={{
        ...TREE_ROOT_STYLE,
        ...(justify === null ? {} : { justifyContent: justify }),
      }}
    >
      <div
        data-frame-block=""
        style={{
          width: SCALE_WIDTH[scale],
          alignSelf: alignSelf(align),
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          ...(zoom === 1 ? {} : { zoom }),
          ...(justify === null ? { flexGrow: 1 } : {}),
        }}
      >
        {renderNode(normalizeFills(tree, theme, theme.background), theme, false, frame)}
      </div>
    </div>
  );
}
