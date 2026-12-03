import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import { buildComparisonProbe } from './comparison-probe.js';

/**
 * Writes the comparison capability probe as an episode and prints the lint and
 * still commands. No model, no network; trees are built with today's blocks.
 */

const OUT = 'out/lab-comparison-probe';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

async function main(): Promise<void> {
  const probe = buildComparisonProbe();
  await mkdir(OUT, { recursive: true });

  const scenes = probe.map((entry) => ({
    id: entry.id,
    device: 'tree',
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${entry.family}: ${entry.note}`,
    themeId: 'studio-dark',
    tree: entry.tree,
  }));

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify(
      { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
      null,
      2,
    )}\n`,
    'utf8',
  );

  const stills = probe.map((_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75));

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        cases: probe.map((entry) => ({
          id: entry.id,
          family: entry.family,
          verdict: entry.verdict,
          note: entry.note,
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`probe: ${String(probe.length)} cases -> ${OUT}/episode.json`);
  for (const entry of probe) {
    console.log(`${entry.id}: ${entry.verdict} — ${entry.family}`);
  }
  console.log(
    `lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json --json`,
  );
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );
}

void main();
