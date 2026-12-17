import { z } from 'zod';
import { badge, card, icon, line, row, stack, text, title } from '../frames/blocks.js';
import type { TreeBadge, TreeVariation, TreeNode } from '../tree/schema.js';
import { TREE_PRESETS, type TreePreset, type TreePresetId } from '../tree/style.js';
import type { DialogueSlots } from './dialogue.js';

/**
 * The composition language of `dialogue`, as data.
 *
 * A frame is `{ relation, slots, composition, preset }`. The model picks the
 * values; this module validates the combination and assembles the tree from a
 * fixed pipeline of independent operations. No function names a combination.
 */

/** The model menu is generated from these values; do not duplicate them in prompts. */
export const DIALOGUE_AXIS_VALUES = {
  orientation: ['vertical', 'horizontal'],
  grouping: ['individual', 'speaker-runs'],
  connection: ['none', 'line'],
  distribution: ['alternating', 'single-track'],
  speakerHighlight: ['none', 'client', 'support'],
} as const;

export const dialogueCompositionSchema = z.object({
  orientation: z.enum(DIALOGUE_AXIS_VALUES.orientation).default('vertical'),
  grouping: z.enum(DIALOGUE_AXIS_VALUES.grouping).default('individual'),
  connection: z.enum(DIALOGUE_AXIS_VALUES.connection).default('none'),
  distribution: z.enum(DIALOGUE_AXIS_VALUES.distribution).default('single-track'),
  /** The participant whose replies are visually highlighted; authorship, not content emphasis. */
  speakerHighlight: z.enum(DIALOGUE_AXIS_VALUES.speakerHighlight).default('none'),
});

export type DialogueComposition = z.infer<typeof dialogueCompositionSchema>;

export const DIALOGUE_PRESET_IDS = ['bubble', 'plain', 'card'] as const satisfies readonly TreePresetId[];
export type DialoguePresetId = (typeof DIALOGUE_PRESET_IDS)[number];

/**
 * Static capacity per reading axis. Horizontal is a cost limit, not a semantic
 * rule; the fit pass (R5) replaces the number with a measurement.
 */
export const DIALOGUE_CAPACITY = {
  vertical: { minUnits: 2, maxUnits: 8 },
  horizontal: { minUnits: 2, maxUnits: 3 },
} as const;

export type DialogueOrientation = keyof typeof DIALOGUE_CAPACITY;

export function dialogueCapacityIssues(
  units: number,
  orientation: DialogueOrientation,
): string[] {
  const { minUnits, maxUnits } = DIALOGUE_CAPACITY[orientation];
  if (units >= minUnits && units <= maxUnits) return [];
  return [`a ${orientation} dialogue holds ${minUnits}–${maxUnits} replies, got ${units}`];
}

/** Side affordance backing the `plain` presentation. */
export const SPEAKER_LABELS = { client: 'Клиент', support: 'Поддержка' } as const;

export function speakerLabel(from: DialogueSlots['messages'][number]['from']): TreeBadge {
  return badge(SPEAKER_LABELS[from], 'surface');
}

export type CompositionIssueCode = 'capacity' | 'incompatible' | 'affordance-missing';

export interface CompositionIssue {
  readonly code: CompositionIssueCode;
  readonly message: string;
}

function sideFor(from: DialogueSlots['messages'][number]['from']): 'start' | 'end' {
  return from === 'client' ? 'start' : 'end';
}

/**
 * Which reply carries the semantic emphasis; `null` means none. The marker
 * belongs to the content; `accentSide` is the legacy film stand-in.
 */
export function emphasisIndexOf(
  messages: DialogueSlots['messages'],
  variation: TreeVariation,
): number | null {
  const declared = messages.findIndex((message) => message.emphasis === true);
  if (declared >= 0) return declared;

  if (variation.accentSide !== undefined) {
    const side = variation.accentSide === 'right' ? 'end' : 'start';
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      const message = messages[index];
      if (message !== undefined && sideFor(message.from) === side) return index;
    }
  }

  return null;
}

export interface ReplyGroup {
  readonly side: 'start' | 'end';
  readonly replies: Array<{
    readonly message: DialogueSlots['messages'][number];
    readonly order: number;
  }>;
}

/**
 * `merge` operation: maximal runs of adjacent replies from the same side.
 * Orders stay as they were, so a merge can never hide a reorder.
 */
export function groupAdjacent(messages: DialogueSlots['messages']): ReplyGroup[] {
  const groups: ReplyGroup[] = [];
  for (const [order, message] of messages.entries()) {
    const side = sideFor(message.from);
    const last = groups[groups.length - 1];
    if (last !== undefined && last.side === side) {
      last.replies.push({ message, order });
    } else {
      groups.push({ side, replies: [{ message, order }] });
    }
  }
  return groups;
}

/** Check the combination before anything is built. */
export function validateDialogueComposition(
  slots: DialogueSlots,
  composition: DialogueComposition,
  preset: TreePreset,
): CompositionIssue[] {
  const issues: CompositionIssue[] = [];
  const count = slots.messages.length;

  const { minUnits, maxUnits } = DIALOGUE_CAPACITY[composition.orientation];
  if (count < minUnits || count > maxUnits) {
    issues.push({
      code: 'capacity',
      message: `a ${composition.orientation} dialogue holds ${minUnits}–${maxUnits} replies, got ${count}`,
    });
  }

  if (composition.orientation === 'horizontal') {
    if (composition.distribution === 'alternating') {
      issues.push({
        code: 'incompatible',
        message: 'a horizontal dialogue cannot alternate the sides by position',
      });
    }
    if (composition.connection === 'line') {
      issues.push({
        code: 'incompatible',
        message: 'a horizontal dialogue has no connector yet',
      });
    }
    if (composition.grouping === 'speaker-runs') {
      issues.push({
        code: 'incompatible',
        message: 'a horizontal dialogue cannot merge speaker runs',
      });
    }
  }

  if (composition.distribution === 'alternating') {
    if (!preset.sideAffordances.includes('position')) {
      issues.push({
        code: 'affordance-missing',
        message: `preset ${preset.id} cannot alternate the sides by position`,
      });
    }
  } else if (!preset.sideAffordances.includes('label')) {
    issues.push({
      code: 'affordance-missing',
      message: `preset ${preset.id} cannot show the side in a single track`,
    });
  }

  if (composition.speakerHighlight !== 'none' && preset.speakerAffordances.length === 0) {
    issues.push({
      code: 'affordance-missing',
      message: `preset ${preset.id} cannot highlight a participant`,
    });
  }

  // Content emphasis is semantic only in this slice. It is not drawn with a
  // colour; motion or scale will present it later, so no affordance is required.

  return issues;
}

export class DialogueCompositionError extends Error {
  readonly issues: readonly CompositionIssue[];

  constructor(issues: readonly CompositionIssue[]) {
    super(issues.map((issue) => issue.message).join('; '));
    this.name = 'DialogueCompositionError';
    this.issues = issues;
  }
}

interface Unit {
  readonly side: 'start' | 'end';
  readonly node: TreeNode;
}

interface ReplySizing {
  readonly width: 'fit' | 'fill';
  readonly maxWidth?: number;
}

function replyNode(
  message: DialogueSlots['messages'][number],
  order: number,
  emphasized: boolean,
  highlight: 'none' | 'client' | 'support',
  preset: TreePreset,
  sizing: ReplySizing,
  showLabel: boolean,
  variation: TreeVariation,
): TreeNode {
  const side = sideFor(message.from);
  const inner: TreeNode[] = [];
  const withAvatar = variation.avatar === true && message.from === 'support';
  const avatarRow = withAvatar && !showLabel;

  if (showLabel) inner.push(speakerLabel(message.from));
  if (withAvatar) inner.push(icon('owl', 32));

  const focused = highlight !== 'none' && message.from === highlight;
  const focusFill = focused && preset.speakerAffordances.includes('fill');
  const focusMarker = focused && preset.speakerAffordances.includes('marker');
  // Colour is the participant channel only. Content emphasis stays in the tree
  // as a semantic marker; motion or scale will present it in a later slice.
  const accentFill = focusFill;
  const marker: 'start' | 'end' | undefined = focusMarker ? 'start' : undefined;

  inner.push(
    text(message.text, 'body', {
      color: accentFill ? 'accentInk' : 'ink',
      maxLines: 4,
    }),
  );

  return card(inner, {
    layout: avatarRow ? 'row' : 'stack',
    ...(avatarRow ? { align: 'center' as const } : {}),
    gap: 4,
    fill: preset.plate ? (accentFill ? 'accent' : 'surface') : 'none',
    radius: preset.radius,
    padding: preset.padding,
    width: sizing.width,
    ...(sizing.maxWidth === undefined ? {} : { maxWidth: sizing.maxWidth }),
    role: 'bubble',
    side,
    order,
    ...(emphasized ? { emphasis: true } : {}),
    ...(marker === undefined ? {} : { marker }),
  });
}

function groupNode(
  group: ReplyGroup,
  preset: TreePreset,
  emphasisIndex: number | null,
  highlight: 'none' | 'client' | 'support',
  sizing: ReplySizing,
  showLabel: boolean,
  variation: TreeVariation,
): TreeNode {
  const replies = group.replies.map(({ message, order }) =>
    replyNode(
      message,
      order,
      order === emphasisIndex,
      highlight,
      preset,
      { width: 'fill' },
      showLabel,
      variation,
    ),
  );

  // The group is a container plate; the replies inside keep their own markers.
  return card(replies, {
    layout: 'stack',
    gap: preset.gap,
    fill: 'surface',
    radius: preset.radius,
    padding: preset.padding,
    width: sizing.width,
  });
}

export interface BuiltDialogue {
  readonly tree: TreeNode;
  readonly composition: DialogueComposition;
  readonly preset: DialoguePresetId;
}

/**
 * Pipeline: units -> merge -> distribution -> orientation -> connection -> title.
 * Each step is independent, so a new combination of existing values needs no
 * new branch here.
 */
export function composeDialogue(
  slots: DialogueSlots,
  input: Partial<DialogueComposition> = {},
  presetId: DialoguePresetId = 'bubble',
  variation: TreeVariation = {},
): BuiltDialogue {
  const composition = dialogueCompositionSchema.parse(input);
  const preset: TreePreset = TREE_PRESETS[presetId];

  const issues = validateDialogueComposition(slots, composition, preset);
  if (issues.length > 0) throw new DialogueCompositionError(issues);

  const emphasisIndex = emphasisIndexOf(slots.messages, variation);
  const showLabel = composition.distribution === 'single-track';
  const alternate = composition.distribution === 'alternating';

  const units: Unit[] =
    composition.grouping === 'speaker-runs'
      ? groupAdjacent(slots.messages).map((group) => ({
          side: group.side,
          node: groupNode(
            group,
            preset,
            emphasisIndex,
            composition.speakerHighlight,
            alternate ? { width: 'fit' } : { width: 'fill' },
            showLabel,
            variation,
          ),
        }))
      : slots.messages.map((message, order) => ({
          side: sideFor(message.from),
          node: replyNode(
            message,
            order,
            order === emphasisIndex,
            composition.speakerHighlight,
            preset,
            alternate ? { width: 'fit', maxWidth: 75 } : { width: 'fill' },
            showLabel,
            variation,
          ),
        }));

  const placed = alternate
    ? units.map((unit) => row([unit.node], { justify: unit.side === 'end' ? 'end' : 'start' }))
    : units.map((unit) => unit.node);

  const body =
    composition.orientation === 'horizontal'
      ? row(placed, { gap: preset.gap, align: 'stretch' })
      : stack(placed, { gap: preset.gap });

  const connected =
    composition.connection === 'line'
      ? row([line({ axis: 'y', color: 'muted' }), body], { gap: 12, align: 'stretch' })
      : body;

  const tree = stack([title(slots.title, variation.titleAlign ?? 'left'), connected], {
    grow: 1,
    padding: 24,
    gap: 12,
  });

  return { tree, composition, preset: presetId };
}
