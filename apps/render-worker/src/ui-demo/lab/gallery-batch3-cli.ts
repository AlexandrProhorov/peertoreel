import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { StorySpecError, compileFrame } from '../scene-kit/stories/compile.js';
import { GALLERY_BATCH_3 } from './gallery-batch3.js';

const OUT = 'out/lab-gallery/batch-3';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const built = GALLERY_BATCH_3.map((frame) => {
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

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        frames: built.map(({ frame, built: result }) => ({
          id: frame.id,
          label: frame.label,
          key: result.key,
          layout: result.layout,
          forms: result.forms.map((form) => ({
            story: form.story,
            key: form.key,
            unitScale: form.unitScale,
            count: form.count,
          })),
          placement: result.placement,
          issues: treeIssues(result.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`batch 3: ${String(built.length)} frames, ${String(broken.length)} broken`);
  for (const { frame, built: result } of built) {
    console.log(
      `  ${frame.id}: ${result.layout.kind} [${result.forms
        .map((form) => `${form.story}/${form.unitScale}/${String(form.count)}`)
        .join(' + ')}]`,
    );
  }
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();
