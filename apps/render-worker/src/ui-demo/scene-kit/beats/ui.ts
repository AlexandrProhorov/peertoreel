import type { CompositeNode, FramePlan, FrameUiItem } from '@peertoreel/contracts';
import { compositeSignature } from './composite.js';

/**
 * Structural grammar of a visual helper. It checks general interface cues,
 * never a fixed artifact anatomy: the model names the artifact and composes
 * the blueprint from the shared bricks.
 */
export interface UiBlueprintSignals {
  readonly cards: number;
  readonly rowLike: number;
  readonly repeatedUnits: number;
  readonly textCount: number;
  readonly distinctTokens: number;
  readonly affordances: number;
}

const CONTAINER_TYPES = new Set<CompositeNode['type']>(['stack', 'row', 'grid', 'overlay', 'card']);

function collect(node: CompositeNode, signals: {
  cards: number;
  rowLike: number;
  repeatedUnits: number;
  textCount: number;
  tokens: Set<string>;
  affordances: number;
}): void {
  if (node.type === 'card') {
    signals.cards += 1;
    if (node.layout === 'row' && node.children.length >= 2) signals.rowLike += 1;
    if (node.fill === 'accent' && node.children.length > 0) signals.affordances += 1;
  }
  if (node.type === 'row' && node.children.length >= 2) signals.rowLike += 1;
  if (node.type === 'badge' || node.type === 'icon') signals.affordances += 1;
  if (node.type === 'text') {
    signals.textCount += 1;
    signals.tokens.add(node.token);
  }
  if (!('children' in node)) return;

  const counts = new Map<CompositeNode['type'], number>();
  for (const child of node.children) {
    if (CONTAINER_TYPES.has(child.type)) counts.set(child.type, (counts.get(child.type) ?? 0) + 1);
  }
  for (const count of counts.values()) {
    if (count >= 2) signals.repeatedUnits = Math.max(signals.repeatedUnits, count);
  }
  for (const child of node.children) collect(child, signals);
}

export function uiBlueprintSignals(node: CompositeNode): UiBlueprintSignals {
  const signals = {
    cards: 0,
    rowLike: 0,
    repeatedUnits: 0,
    textCount: 0,
    tokens: new Set<string>(),
    affordances: 0,
  };
  collect(node, signals);
  return {
    cards: signals.cards,
    rowLike: signals.rowLike,
    repeatedUnits: signals.repeatedUnits,
    textCount: signals.textCount,
    distinctTokens: signals.tokens.size,
    affordances: signals.affordances,
  };
}

export function planUiItem(plan: FramePlan): FrameUiItem | undefined {
  for (const shelf of plan.body.shelves) {
    for (const item of shelf.items) {
      if (item.type === 'ui') return item;
    }
  }
  return undefined;
}

/** Structural skeleton of a UI helper; text and artifact label are ignored. */
export function uiSkeleton(item: FrameUiItem): string {
  return compositeSignature(item.blueprint);
}

export function uiArtifactKey(artifact: string): string {
  return artifact.trim().toLowerCase().replace(/\s+/gu, ' ');
}

/** Addressable diagnostics for a plan-level `ui` blueprint. Empty means the blueprint is UI-shaped. */
export function uiBlueprintIssues(node: CompositeNode): string[] {
  const signals = uiBlueprintSignals(node);
  const issues: string[] = [];
  const hasSurface = signals.cards >= 1 || signals.repeatedUnits >= 2;
  const hasStructure =
    signals.rowLike >= 2 ||
    signals.repeatedUnits >= 2 ||
    (signals.rowLike >= 1 && signals.textCount >= 3 && signals.affordances >= 1);
  const hasHierarchy =
    signals.distinctTokens >= 2 || signals.textCount >= 3 || (signals.rowLike >= 2 && signals.repeatedUnits >= 2);

  if (!hasSurface) {
    issues.push('нужна поверхность интерфейса: card или повторяющиеся карточки/строки');
  }
  if (!hasStructure) {
    issues.push(
      'нет интерфейсной структуры: собери минимум две строки/поля, повторяющиеся карточки-сообщения или строку с иконкой и 3 текстами',
    );
  }
  if (!hasHierarchy) {
    issues.push('нет иерархии текста: используй минимум два токена (например caption + card/body) или три текста');
  }
  return issues;
}
