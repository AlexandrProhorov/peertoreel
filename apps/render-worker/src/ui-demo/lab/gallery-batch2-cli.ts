import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { GALLERY_BATCH_2 } from './gallery-batch2.js';

const OUT = 'out/lab-gallery/batch-2';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

const EMPTY_SCORES = {
  focus: null,
  hierarchy: null,
  geometry: null,
  space: null,
  readability: null,
  meaning: null,
  novelty: null,
  buildability: null,
  repeatability: null,
  llm: null,
} as const;

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const scenes = GALLERY_BATCH_2.map((frame) => ({
    id: frame.id,
    device: 'tree' as const,
    anchor: frame.anchor,
    scale: frame.scale,
    zoom: frame.zoom ?? 1,
    align: frame.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${frame.story}/${frame.variant}`,
    themeId: frame.themeId,
    tree: frame.tree,
  }));

  const stills = GALLERY_BATCH_2.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = GALLERY_BATCH_2.flatMap((frame) =>
    treeIssues(frame.tree).map((issue) => `${frame.id}: ${issue}`),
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
    `${OUT}/analytics.json`,
    `${JSON.stringify(
      {
        batch: 2,
        content: 'Что входит в тариф',
        frames: GALLERY_BATCH_2.map((frame) => ({
          id: frame.id,
          story: frame.story,
          variant: frame.variant,
          label: frame.label,
          placement: `${frame.scale}/${frame.anchor}/${frame.align}/zoom ${String(frame.zoom ?? 1)}`,
          issues: treeIssues(frame.tree),
          scores: { ...EMPTY_SCORES },
          metrics: {
            boxes: null,
            coverage: null,
            empty: null,
            lineOffset: null,
            columnEdgeDelta: null,
            rowHeightSpread: null,
            overflow: null,
            depth: null,
            primitives: null,
          },
          notes: '',
          verdict: 'unrated',
        })),
        stories: [],
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`gallery batch 2: ${String(GALLERY_BATCH_2.length)} frames, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();
