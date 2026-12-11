import type { TreeText, TreeNode } from './schema.js';
import { isLeafNode } from './schema.js';

/**
 * Facts a frame contract reads from a built tree.
 *
 * The collector is layout-agnostic: it walks any tree, records cards with their
 * declared semantics (`role`, `side`) and the plain text outside cards. A
 * contract may look at these facts, never at coordinates.
 */

export type Side = 'start' | 'end';

export interface CardFact {
  readonly fill: string | undefined;
  readonly width: string | undefined;
  readonly maxWidth: number | undefined;
  readonly side: Side | undefined;
  readonly role:
    | 'bubble'
    | 'step'
    | 'side'
    | 'value'
    | 'root'
    | 'part'
    | 'object'
    | 'criterion'
    | 'cell'
    | undefined;
  readonly order: number | undefined;
  readonly emphasis: boolean | undefined;
  readonly texts: number;
  readonly icons: number;
}

export interface Facts {
  readonly cards: CardFact[];
  readonly plainTexts: TreeText[];
  readonly rows: Array<{ readonly justify: string | undefined; readonly cards: number }>;
}

export function isTitle(text: TreeText): boolean {
  return text.role === 'title';
}

export function countTexts(node: TreeNode): number {
  if (node.type === 'text') return 1;
  if (isLeafNode(node)) return 0;
  return node.children.reduce((sum, child) => sum + countTexts(child), 0);
}

export function countIcons(node: TreeNode): number {
  if (node.type === 'icon') return 1;
  if (isLeafNode(node)) return 0;
  return node.children.reduce((sum, child) => sum + countIcons(child), 0);
}

function collect(
  node: TreeNode,
  facts: { cards: CardFact[]; plainTexts: TreeText[]; rows: Facts['rows'] },
  context: { inCard: boolean },
): void {
  if (isLeafNode(node)) {
    if (node.type === 'text' && !context.inCard) facts.plainTexts.push(node);
    return;
  }

  if (node.type === 'card') {
    facts.cards.push({
      fill: node.fill,
      width: node.width,
      maxWidth: node.maxWidth,
      side: node.side,
      role: node.role,
      order: node.order,
      emphasis: node.emphasis,
      texts: countTexts(node),
      icons: countIcons(node),
    });
    for (const child of node.children) {
      collect(child, facts, { inCard: true });
    }
    return;
  }

  if (node.type === 'row') {
    const index = facts.rows.length;
    facts.rows.push({ justify: node.justify, cards: 0 });
    const before = facts.cards.length;
    for (const child of node.children) {
      collect(child, facts, { inCard: context.inCard });
    }
    facts.rows[index] = {
      justify: node.justify,
      cards: facts.cards.length - before,
    };
    return;
  }

  for (const child of node.children) {
    collect(child, facts, context);
  }
}

export function factsOf(tree: TreeNode): Facts {
  const facts = { cards: [] as CardFact[], plainTexts: [] as TreeText[], rows: [] as Facts['rows'] };
  collect(tree, facts, { inCard: false });
  return facts;
}
