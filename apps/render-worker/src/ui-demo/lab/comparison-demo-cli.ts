import { mkdir, writeFile } from 'node:fs/promises';
import { SCENE_FPS } from '../../video-target.js';
import {
  COMPARISON_PRESET_IDS,
  type ComparisonPresetId,
} from '../scene-kit/relations/style.js';
import { buildComparisonDemo } from './comparison-demo.js';

const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

function readPreset(): ComparisonPresetId {
  const position = process.argv.indexOf('--preset');
  if (position === -1) return 'plate';

  const value = process.argv[position + 1];
  if (value === undefined || !(COMPARISON_PRESET_IDS as readonly string[]).includes(value)) {
    throw new Error(`--preset needs one of ${COMPARISON_PRESET_IDS.join(' / ')}`);
  }

  return value as ComparisonPresetId;
}

async function main(): Promise<void> {
  const preset = readPreset();
  const OUT = preset === 'plate' ? 'out/lab-comparison-demo' : `out/lab-comparison-demo-${preset}`;
  const demo = buildComparisonDemo(preset);
  await mkdir(OUT, { recursive: true });

  const scenes = demo.map((entry) => ({
    id: entry.id,
    device: 'tree',
    anchor: entry.anchor,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: entry.label,
    themeId: 'studio-dark',
    tree: entry.tree,
  }));

  const stills = demo.map((_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75));
  const broken = demo.filter((entry) => entry.issues.length > 0);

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
        preset,
        cases: demo.map((entry) => ({
          id: entry.id,
          label: entry.label,
          view: entry.view,
          issues: entry.issues,
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `comparison demo (${preset}): ${String(demo.length)} cases, ${String(broken.length)} broken`,
  );
  console.log(
    `lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json --json`,
  );
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) {
    throw new Error(
      broken.map((entry) => `${entry.id}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
