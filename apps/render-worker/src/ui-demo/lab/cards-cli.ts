import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { StorySpecError, compileFrame } from '../scene-kit/stories/compile.js';
import type { FrameRequest } from '../scene-kit/stories/schema.js';
import { treeIssues } from '../scene-kit/tree/schema.js';

/**
 * Author mode: five action cards written as a block request, not as a story.
 * The card skeleton (circle → label → plus) lives inside the `cards` block.
 */

const OUT = 'out/lab-cards';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const EMOJI = ['🙂', '⚡', '💾', '🎧', '📡', '🌍'];

const cards = (labels: readonly (string | undefined)[]) =>
  labels.map((label, index) => ({
    emoji: EMOJI[index] ?? '•',
    ...(label === undefined ? {} : { label }),
  }));

const block = (params: Record<string, string>, slots: unknown): FrameRequest['forms'][number] => ({
  blocks: [{ block: 'cards', params }],
  slots,
});

const FRAMES: ReadonlyArray<{ id: string; label: string; request: FrameRequest }> = [
  {
    id: 'cards-row',
    label: 'пять карточек в ряд',
    request: {
      frameTitle: 'Команда',
      footer: 'пять участников',
      forms: [
        block(
          { layout: 'row', leading: 'circle', trailing: 'plus' },
          { cards: cards([undefined, undefined, undefined, undefined, undefined]) },
        ),
      ],
    },
  },
  {
    id: 'cards-grid',
    label: 'шесть карточек сеткой',
    request: {
      frameTitle: 'Что входит',
      footer: 'выберите нужное',
      forms: [
        block(
          { layout: 'grid2', leading: 'circle', trailing: 'chevron' },
          { cards: cards(['Аня', 'Скорость', 'Бэкап', 'Поддержка', 'Роутер', 'Облако']) },
        ),
      ],
    },
  },
  {
    id: 'cards-list',
    label: 'пять карточек списком',
    request: {
      frameTitle: 'Готово',
      footer: 'всё подключено',
      forms: [
        block(
          { layout: 'list', leading: 'emoji', trailing: 'check' },
          { cards: cards(['Аня', 'Скорость', 'Бэкап', 'Поддержка', 'Роутер']) },
        ),
      ],
    },
  },
];

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const built = FRAMES.map((frame) => {
    try {
      return { frame, built: compileFrame(frame.request) };
    } catch (error: unknown) {
      if (error instanceof StorySpecError) {
        throw new Error(
          `${frame.id}: ${error.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ')}`,
        );
      }
      throw error;
    }
  });

  const scenes = built.map(({ frame, built: result }) => ({
    id: frame.id,
    device: 'tree' as const,
    anchor: result.placement.anchor,
    scale: result.placement.width,
    zoom: result.placement.zoom ?? 1,
    align: result.placement.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: result.key,
    themeId: 'studio-dark',
    tree: result.tree,
  }));

  const stills = built.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = built.flatMap(({ frame, built: result }) =>
    treeIssues(result.tree).map((issue) => `${frame.id}: ${issue}`),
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

  console.log(`cards: ${String(built.length)} frames, ${String(broken.length)} broken`);
  for (const { frame, built: result } of built) {
    console.log(`  ${frame.id}: ${result.key}`);
  }
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();
