import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { REFERENCE_VARIANTS } from './reference-variants.js';

const OUT = 'out/lab-reference-variants';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

async function main(): Promise<void> {
  await mkdir(OUT, { recursive: true });

  const scenes = REFERENCE_VARIANTS.map((variant) => ({
    id: variant.id,
    device: 'tree' as const,
    anchor: variant.anchor,
    scale: variant.scale,
    align: variant.align,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: variant.label,
    themeId: variant.themeId,
    tree: variant.tree,
  }));

  const stills = REFERENCE_VARIANTS.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = REFERENCE_VARIANTS.flatMap((variant) =>
    treeIssues(variant.tree).map((issue) => `${variant.id}: ${issue}`),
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
        cases: REFERENCE_VARIANTS.map((variant) => ({
          id: variant.id,
          story: variant.story,
          variant: variant.variant,
          label: variant.label,
          theme: variant.themeId,
          scale: variant.scale,
          anchor: variant.anchor,
          align: variant.align,
          issues: treeIssues(variant.tree),
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`reference variants: ${String(REFERENCE_VARIANTS.length)} cases, ${String(broken.length)} broken`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) throw new Error(broken.join(' | '));
}

void main();
