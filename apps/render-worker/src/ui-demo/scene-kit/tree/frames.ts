import type { TreeNode, TreeText, TreeVariation } from './schema.js';

/**
 * Frame contracts: the model still builds the tree, but a frame declares the
 * invariants its layout must keep. A contract is checked on the tree, before
 * rendering, and it never dictates exact coordinates.
 *
 * `variation` is the model's own choice within the contract: the accent side,
 * a bubble avatar, the title alignment. The contract verifies consistency.
 */

export type TreeFrame = 'chat' | 'push-list' | 'comparison';

interface CardFact {
  readonly fill: string | undefined;
  readonly width: string | undefined;
  readonly maxWidth: number | undefined;
  readonly justify: string | undefined;
  readonly texts: number;
  readonly icons: number;
}

interface Facts {
  readonly cards: CardFact[];
  readonly plainTexts: TreeText[];
  readonly rows: Array<{ readonly justify: string | undefined; readonly cards: number }>;
}

function countTexts(node: TreeNode): number {
  if (node.type === 'text') return 1;
  if (node.type === 'icon' || node.type === 'line' || node.type === 'pill') return 0;
  return node.children.reduce((sum, child) => sum + countTexts(child), 0);
}

function countIcons(node: TreeNode): number {
  if (node.type === 'icon') return 1;
  if (node.type === 'text' || node.type === 'line' || node.type === 'pill') return 0;
  return node.children.reduce((sum, child) => sum + countIcons(child), 0);
}

function collect(
  node: TreeNode,
  facts: { cards: CardFact[]; plainTexts: TreeText[]; rows: Facts['rows'] },
  context: { inCard: boolean; justify: string | undefined },
): void {
  switch (node.type) {
    case 'text':
      if (!context.inCard) facts.plainTexts.push(node);
      return;
    case 'icon':
    case 'line':
    case 'pill':
      return;
    case 'card':
      facts.cards.push({
        fill: node.fill,
        width: node.width,
        maxWidth: node.maxWidth,
        justify: context.justify,
        texts: countTexts(node),
        icons: countIcons(node),
      });
      for (const child of node.children) {
        collect(child, facts, { inCard: true, justify: context.justify });
      }
      return;
    case 'row': {
      const index = facts.rows.length;
      facts.rows.push({ justify: node.justify, cards: 0 });
      const before = facts.cards.length;
      for (const child of node.children) {
        collect(child, facts, { inCard: context.inCard, justify: node.justify });
      }
      facts.rows[index] = {
        justify: node.justify,
        cards: facts.cards.length - before,
      };
      return;
    }
    default:
      for (const child of node.children) {
        collect(child, facts, context);
      }
  }
}

function factsOf(tree: TreeNode): Facts {
  const facts = { cards: [] as CardFact[], plainTexts: [] as TreeText[], rows: [] as Facts['rows'] };
  collect(tree, facts, { inCard: false, justify: undefined });
  return facts;
}

export function frameIssues(
  tree: TreeNode,
  frame: TreeFrame,
  variation: TreeVariation = {},
): string[] {
  const facts = factsOf(tree);
  const issues: string[] = [];

  switch (frame) {
    case 'chat': {
      const title = facts.plainTexts.filter(
        (text) => text.token === 'headline' || text.token === 'card',
      );
      if (title.length === 0) issues.push('chat needs a title outside the bubbles');
      if (facts.cards.length < 2 || facts.cards.length > 5) {
        issues.push(`chat needs 2–5 bubbles, got ${String(facts.cards.length)}`);
      }
      for (const card of facts.cards) {
        if (card.maxWidth === undefined || card.maxWidth > 75) {
          issues.push('a chat bubble must declare maxWidth ≤ 75');
        }
      }
      if (!facts.cards.some((card) => card.justify === 'end')) {
        issues.push('chat needs at least one right-aligned bubble');
      }

      if (variation.accentSide !== undefined) {
        const side = variation.accentSide === 'right' ? 'end' : 'start';
        const accent = facts.cards.filter((card) => card.fill === 'accent');
        if (!accent.some((card) => card.justify === side)) {
          issues.push(`accent bubbles must be on the ${variation.accentSide}`);
        }
      }

      if (variation.avatar === true && !facts.cards.some((card) => card.icons > 0)) {
        issues.push('avatar=true needs an icon inside a bubble');
      }

      if (variation.titleAlign !== undefined) {
        const first = title[0];
        const raw = first?.align;
        const align = raw === 'start' ? 'left' : raw === 'end' ? 'right' : (raw ?? 'left');
        if (first !== undefined && align !== variation.titleAlign) {
          issues.push(`title must be aligned ${variation.titleAlign}`);
        }
      }

      return issues;
    }
    case 'push-list': {
      if (facts.cards.length < 2 || facts.cards.length > 4) {
        issues.push(`push-list needs 2–4 cards, got ${String(facts.cards.length)}`);
      }
      for (const card of facts.cards) {
        if (card.width !== 'fill') issues.push('every push card must be width "fill"');
        if (card.texts === 0) issues.push('every push card needs at least one text');
      }
      return issues;
    }
    case 'comparison': {
      const pair = facts.rows.filter((row) => row.cards === 2);
      if (pair.length !== 1) {
        issues.push(`comparison needs exactly one row with two cards, got ${String(pair.length)}`);
      }
      if (!facts.cards.some((card) => card.fill === 'accent')) {
        issues.push('comparison needs one accented card');
      }
      return issues;
    }
  }
}
