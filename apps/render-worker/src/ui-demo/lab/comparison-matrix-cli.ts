import { mkdir, writeFile } from 'node:fs/promises';
import { MATRIX_SCENE_FRAMES, buildComparisonMatrix, type MatrixCase } from './comparison-matrix.js';

const OUT = 'out/lab-comparison-matrix';
const CHUNK = 12;

async function main(): Promise<void> {
  const matrix = buildComparisonMatrix();
  await mkdir(OUT, { recursive: true });

  const chunks: MatrixCase[][] = [];
  for (let index = 0; index < matrix.cases.length; index += CHUNK) {
    chunks.push(matrix.cases.slice(index, index + CHUNK));
  }

  const episodes: Array<{ file: string; from: number; to: number; stills: number[] }> = [];

  for (const [index, cases] of chunks.entries()) {
    const first = cases[0];
    if (first === undefined) continue;

    const id = String(index + 1).padStart(2, '0');
    const file = `${OUT}/episode-${id}.json`;
    const scenes = cases.map((entry) => ({
      id: `c-${String(entry.index)}`,
      device: 'tree',
      durationSec: 2,
      revealSec: 0.4,
      narration: `${entry.fixture}/${entry.key}`,
      themeId: 'studio-dark',
      tree: entry.tree,
    }));

    await writeFile(
      file,
      `${JSON.stringify(
        { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
        null,
        2,
      )}\n`,
      'utf8',
    );

    const stills = cases
      .filter((entry) => entry.stillFrame !== null)
      .map(
        (entry) =>
          (entry.index - first.index) * MATRIX_SCENE_FRAMES +
          Math.round(MATRIX_SCENE_FRAMES * 0.75),
      );

    episodes.push({
      file,
      from: first.index,
      to: cases.at(-1)?.index ?? first.index,
      stills,
    });
  }

  const broken = matrix.cases.filter((entry) => entry.issues.length > 0);

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        cases: matrix.cases.map((entry) => ({
          index: entry.index,
          fixture: entry.fixture,
          key: entry.key,
          issues: entry.issues,
          stillFrame: entry.stillFrame,
        })),
        invalid: matrix.invalid,
        structural: { total: matrix.cases.length, broken: broken.length },
        episodes,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `comparison matrix: ${String(matrix.cases.length)} valid, ${String(matrix.invalid.length)} rejected, ${String(broken.length)} broken, ${String(episodes.length)} episode(s)`,
  );
  for (const episode of episodes) {
    console.log(
      `lint ${episode.file}: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${episode.file} --json`,
    );
    if (episode.stills.length > 0) {
      console.log(
        `stills ${episode.file}: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${episode.file} --out ${OUT}/render-${episode.file.slice(-7, -5)} --stills ${episode.stills.join(',')} --stills-only`,
      );
    }
  }

  if (broken.length > 0) {
    throw new Error(
      broken.map((entry) => `${entry.fixture}/${entry.key}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
