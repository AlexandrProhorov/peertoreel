import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { emojiIcon, stack, text } from '../scene-kit/frames/blocks.js';
import { treeIssues, type TreeNode } from '../scene-kit/tree/schema.js';
import type { UiThemeId } from '../scene-kit/themes.js';

/**
 * Visual language check: no cards, no lists. A full-bleed field, display type
 * and one large subject. If this still looks like yesterday, the problem is the
 * visual vocabulary, not the frame structure.
 */

const OUT = 'out/lab-visual';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

interface VisualCase {
  readonly id: string;
  readonly themeId: UiThemeId;
  readonly tree: TreeNode;
}

const CASES: readonly VisualCase[] = [
  {
    id: 'number-lime',
    themeId: 'studio-lime',
    tree: stack(
      [
        text('подписка', 'caption', { color: 'muted' }),
        text('1 568 ₽', 'display', { color: 'ink' }),
        text('в месяц, без скрытых платежей', 'body', { color: 'ink' }),
      ],
      { grow: 1, padding: 64, gap: 16, justify: 'end' },
    ),
  },
  {
    id: 'quote-light',
    themeId: 'studio-light',
    tree: stack(
      [
        text('«Сделали за минуту»', 'display', { color: 'ink', align: 'center' }),
        text('клиент, вторник', 'caption', { color: 'muted', align: 'center' }),
      ],
      { grow: 1, padding: 64, gap: 24, justify: 'center', align: 'center' },
    ),
  },
  {
    id: 'rocket-dark',
    themeId: 'studio-dark',
    tree: stack(
      [
        emojiIcon('🚀', 320),
        text('моушн-графики', 'display', { color: 'ink', align: 'center' }),
        text('реверс-инжиниринг в три шага', 'body', { color: 'muted', align: 'center' }),
      ],
      { grow: 1, padding: 64, gap: 24, justify: 'center', align: 'center' },
    ),
  },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const scenes = CASES.map((entry) => ({
    id: entry.id,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: entry.id,
    themeId: entry.themeId,
    tree: entry.tree,
  }));

  const stills = CASES.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = CASES.flatMap((entry) =>
    treeIssues(entry.tree).map((issue) => `${entry.id}: ${issue}`),
  );

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify(
      { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
      null,
      2,
    )}\n`,
    'utf8',
  );

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        cases: CASES.map((entry) => ({
          id: entry.id,
          theme: entry.themeId,
          issues: treeIssues(entry.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`visual: ${String(CASES.length)} cases, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();
