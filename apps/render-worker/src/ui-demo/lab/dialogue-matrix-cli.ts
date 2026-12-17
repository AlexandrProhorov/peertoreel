import { mkdir, writeFile } from 'node:fs/promises';
import { MATRIX_SCENE_FRAMES, buildMatrix, type MatrixCase } from './dialogue-matrix.js';

/**
 * Writes the edge-case matrix as several episodes (the episode schema allows
 * at most 12 scenes) and prints the lint/still commands. No model, no network.
 */

const OUT = 'out/lab-dialogue-matrix';
const CHUNK = 12;

async function main(): Promise<void> {
  const matrix = buildMatrix();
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
      id: `m-${String(entry.index)}`,
      device: 'tree',
      durationSec: 2,
      revealSec: 0.4,
      narration: `${entry.content}/${entry.key}`,
      themeId: 'studio-dark',
      tree: entry.tree,
      frame: 'chat' as const,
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

  const broken = matrix.cases.filter((entry) => entry.structural.length > 0);

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        cases: matrix.cases.map((entry) => ({
          index: entry.index,
          content: entry.content,
          preset: entry.preset,
          composition: entry.composition,
          key: entry.key,
          structural: entry.structural,
          stillFrame: entry.stillFrame,
        })),
        structural: { total: matrix.cases.length, broken: broken.length },
        episodes,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `matrix: ${String(matrix.cases.length)} cases, ${String(broken.length)} broken, ${String(episodes.length)} episode(s)`,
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
      `matrix has structural failures: ${broken
        .map((entry) => `${String(entry.index)}: ${entry.structural.join('; ')}`)
        .join(' | ')}`,
    );
  }
}

void main();
