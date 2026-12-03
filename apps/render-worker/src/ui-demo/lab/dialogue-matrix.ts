import { SCENE_FPS } from '../../video-target.js';
import {
  composeDialogue,
  dialogueContract,
  validateDialogueComposition,
  type DialogueComposition,
  type DialoguePresetId,
} from '../scene-kit/relations/dialogue.js';
import { treeIssues, treeNodeSchema, type TreeNode } from '../scene-kit/tree/schema.js';
import { TREE_PRESETS } from '../scene-kit/tree/style.js';
import { CONTENT_SLOTS, compositionKey, type ContentId } from './dialogue-experiment.js';

/**
 * Edge-case matrix for the browser linter.
 *
 * Unit tests prove the tree shape; only Chromium proves boxes. The matrix puts
 * every composition family through a few presets and content lengths, with
 * special attention to the depth-7 grouped/alternating/rail case and the plain
 * emphasis marker.
 */

const MATRIX_PRESETS: readonly DialoguePresetId[] = ['bubble', 'plain', 'card'];
const CONTENT_IDS: readonly ContentId[] = ['short', 'long', 'five', 'tariffs', 'rich'];

const CASES: readonly DialogueComposition[] = [
  {
    orientation: 'vertical',
    grouping: 'individual',
    connection: 'none',
    distribution: 'alternating',
    speakerHighlight: 'none',
  },
  {
    orientation: 'vertical',
    grouping: 'individual',
    connection: 'line',
    distribution: 'single-track',
    speakerHighlight: 'none',
  },
  {
    orientation: 'vertical',
    grouping: 'speaker-runs',
    connection: 'line',
    distribution: 'single-track',
    speakerHighlight: 'none',
  },
  {
    orientation: 'vertical',
    grouping: 'speaker-runs',
    connection: 'line',
    distribution: 'alternating',
    speakerHighlight: 'none',
  },
  {
    orientation: 'vertical',
    grouping: 'speaker-runs',
    connection: 'none',
    distribution: 'single-track',
    speakerHighlight: 'none',
  },
  {
    orientation: 'vertical',
    grouping: 'individual',
    connection: 'none',
    distribution: 'single-track',
    speakerHighlight: 'support',
  },
  {
    orientation: 'vertical',
    grouping: 'speaker-runs',
    connection: 'line',
    distribution: 'single-track',
    speakerHighlight: 'support',
  },
  {
    orientation: 'horizontal',
    grouping: 'individual',
    connection: 'none',
    distribution: 'single-track',
    speakerHighlight: 'none',
  },
];

const DURATION_SEC = 2;
export const MATRIX_SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

export interface MatrixCase {
  readonly index: number;
  readonly content: ContentId;
  readonly preset: DialoguePresetId;
  readonly composition: DialogueComposition;
  readonly key: string;
  readonly tree: TreeNode;
  readonly structural: string[];
  stillFrame: number | null;
}

export interface Matrix {
  readonly cases: MatrixCase[];
  readonly scenes: Array<Record<string, unknown>>;
  readonly stills: number[];
}

export function buildMatrix(): Matrix {
  const cases: MatrixCase[] = [];

  for (const content of CONTENT_IDS) {
    const slots = CONTENT_SLOTS[content];

    for (const composition of CASES) {
      for (const preset of MATRIX_PRESETS) {
        const issues = validateDialogueComposition(slots, composition, TREE_PRESETS[preset]);
        if (issues.length > 0) continue;

        const { tree } = composeDialogue(slots, composition, preset);
        const structural = [...treeIssues(tree), ...dialogueContract(tree)];
        if (!treeNodeSchema.safeParse(tree).success) structural.push('schema: invalid tree');

        cases.push({
          index: cases.length,
          content,
          preset,
          composition,
          key: compositionKey({ composition, preset }),
          tree,
          structural,
          stillFrame: null,
        });
      }
    }
  }

  function markStill(
    content: ContentId,
    preset: DialoguePresetId,
    test: (entry: MatrixCase) => boolean,
  ): void {
    const entry = cases.find(
      (candidate) => candidate.content === content && candidate.preset === preset && test(candidate),
    );
    if (entry !== undefined) {
      entry.stillFrame = entry.index * MATRIX_SCENE_FRAMES + Math.round(MATRIX_SCENE_FRAMES * 0.75);
    }
  }

  // Depth 7: grouped + rail + alternating.
  markStill(
    'long',
    'card',
    (entry) =>
      entry.composition.grouping === 'speaker-runs' &&
      entry.composition.connection === 'line' &&
      entry.composition.distribution === 'alternating',
  );
  // Plain emphasis marker in a single track.
  markStill(
    'long',
    'plain',
    (entry) =>
      entry.composition.grouping === 'individual' &&
      entry.composition.connection === 'line' &&
      entry.composition.distribution === 'single-track',
  );
  // Participant focus: all support replies carry the marker or fill.
  markStill(
    'rich',
    'plain',
    (entry) =>
      entry.composition.speakerHighlight === 'support' &&
      entry.composition.grouping === 'individual',
  );
  // Horizontal: the only content where it is legal.
  markStill('short', 'plain', (entry) => entry.composition.orientation === 'horizontal');

  const scenes = cases.map((entry) => ({
    id: `m-${String(entry.index)}`,
    device: 'tree',
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${entry.content}/${entry.key}`,
    themeId: 'studio-dark',
    tree: entry.tree,
    frame: 'chat' as const,
  }));

  return {
    cases,
    scenes,
    stills: cases
      .map((entry) => entry.stillFrame)
      .filter((frame): frame is number => frame !== null),
  };
}
