import { dialogueContract } from '../relations/dialogue.js';
import { factsOf } from './facts.js';
import type { TreeVariation, TreeNode } from './schema.js';

/**
 * Frame contracts: a frame declares the invariants its layout must keep, and
 * the contract is checked on the tree before rendering. It never dictates exact
 * coordinates.
 *
 * Contracts speak frame semantics: a bubble declares its side, a title is
 * marked as one. Structure is checked as a second layer (counts, widths), never
 * as a substitute for meaning.
 *
 * `chat` is ported to the `dialogue` relation (ADR-0018) and keeps its id as an
 * alias; `push-list` and `comparison` still live here until their relations land.
 *
 * `variation` is the model's own choice within the contract: which reply is
 * accented (`accent`, or the legacy `accentSide`), a bubble avatar, the title
 * alignment. Emphasis is a semantic marker; how it looks is the preset's job.
 */

export type TreeFrame = 'chat' | 'push-list' | 'comparison';

export function frameIssues(
  tree: TreeNode,
  frame: TreeFrame,
  variation: TreeVariation = {},
): string[] {
  if (frame === 'chat') {
    return dialogueContract(tree, variation);
  }

  const facts = factsOf(tree);
  const issues: string[] = [];

  switch (frame) {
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
