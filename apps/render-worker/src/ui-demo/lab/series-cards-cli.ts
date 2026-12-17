import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { StorySpecError, compileFrame } from '../scene-kit/stories/compile.js';
import type { FrameRequest } from '../scene-kit/stories/schema.js';
import { assignSeries } from '../scene-kit/stories/series.js';
import { treeIssues } from '../scene-kit/tree/schema.js';

/**
 * S4: the author leaves the card layout open, the series fills it. Same content
 * in six frames; layouts alternate without adjacent repeats.
 */

const OUT = 'out/lab-series-cards';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;
const SEED = 7;

const EMOJI = ['🙂', '⚡', '💾', '🎧'];

const CARDS = EMOJI.map((emoji) => ({ emoji }));

const frames: FrameRequest[] = Array.from({ length: 6 }, (_, index) => ({
  frameTitle: `Команда ${String(index + 1)}`,
  footer: 'серия без повторов',
  forms: [
    {
      blocks: [{ block: 'cards', params: { leading: 'circle', trailing: 'plus' } }],
      slots: { cards: CARDS },
    },
  ],
}));

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const series = assignSeries(frames, { seed: SEED });

  const built = series.frames.map((request, index) => {
    try {
      return { index, request, built: compileFrame(request) };
    } catch (error: unknown) {
      if (error instanceof StorySpecError) {
        throw new Error(
          `${String(index)}: ${error.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ')}`,
        );
      }
      throw error;
    }
  });

  const scenes = built.map(({ index, built: result }) => ({
    id: `series-${String(index + 1)}`,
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
  const broken = built.flatMap(({ index, built: result }) =>
    treeIssues(result.tree).map((issue) => `${String(index)}: ${issue}`),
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

  console.log(`series: ${String(series.measurement.frames)} frames, seed ${String(SEED)}`);
  console.log(`  unique ${String(series.measurement.unique)}, adjacent ${String(series.measurement.adjacentRepeats)}, maxInWindow ${String(series.measurement.maxInWindow)}`);
  console.log(`  layouts: ${Object.entries(series.measurement.perLayout).map(([key, value]) => `${key}=${String(value)}`).join(', ')}`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();
