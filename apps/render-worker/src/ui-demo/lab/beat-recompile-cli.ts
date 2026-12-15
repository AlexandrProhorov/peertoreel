import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { framePlanSchema, seriesBriefSchema } from '@peertoreel/contracts';
import { assembleFramePlan, detailerFillSchema } from '../scene-kit/beats/architect.js';
import { compileBeat } from '../scene-kit/beats/compile.js';
import { beatScene, makeEpisode, nextRenderStem, optionValue, renderWorkerDir, stillFrames } from '../pipeline/support.js';

/**
 * Recompile saved beat artifacts (plan + detailer fill) without any LLM call.
 * Useful to re-render old topics after a builder/compiler change:
 *
 *   ui:beat-recompile --topic spam-calls [--seed 23]
 */
async function recompile(topicId: string, seedOverride: number | undefined): Promise<void> {
  const artifactsRoot = optionValue('--artifacts') ?? path.join(renderWorkerDir, 'out/lab-beat/topics');
  const topicDir = path.join(artifactsRoot, topicId);
  const series = seriesBriefSchema.parse(JSON.parse(await readFile(path.join(topicDir, 'series-brief.json'), 'utf8')) as unknown);
  let seed = seedOverride ?? 7;
  try {
    const report = JSON.parse(await readFile(path.join(topicDir, 'report.json'), 'utf8')) as { seed?: unknown };
    if (seedOverride === undefined && typeof report.seed === 'number') seed = report.seed;
  } catch {
    // report is optional for rebuilt artifacts
  }
  const durations = new Map<string, number>();
  try {
    const oldEpisode = JSON.parse(await readFile(path.join(topicDir, 'episode.json'), 'utf8')) as {
      scenes?: { id?: string; durationSec?: number }[];
    };
    for (const scene of oldEpisode.scenes ?? []) {
      if (typeof scene.id === 'string' && typeof scene.durationSec === 'number') durations.set(scene.id, scene.durationSec);
    }
  } catch {
    // fall back to 4s per scene
  }

  const scenes = [];
  for (const brief of series.beats) {
    const beatDir = path.join(topicDir, 'beats', brief.id);
    const plan = framePlanSchema.parse(JSON.parse(await readFile(path.join(beatDir, 'architect.json'), 'utf8')) as unknown);
    const fill = detailerFillSchema.parse(JSON.parse(await readFile(path.join(beatDir, 'blocks.json'), 'utf8')) as unknown);
    const compiled = compileBeat(assembleFramePlan(plan, fill));
    const id = `${series.id}-${brief.id}`;
    scenes.push(
      beatScene({
        id,
        themeId: plan.themeId,
        tree: compiled.tree,
        narration: brief.thesis,
        durationSec: durations.get(id) ?? 4,
      }),
    );
  }
  const episode = makeEpisode(scenes);
  const frames = stillFrames(scenes);
  const renderDir = path.join(renderWorkerDir, 'out/render');
  await mkdir(renderDir, { recursive: true });
  const stem = await nextRenderStem(renderDir, `${topicId}-seed${String(seed)}`);
  const episodePath = path.join(renderDir, `${stem}-episode.json`);
  await writeFile(episodePath, `${JSON.stringify(episode, null, 2)}\n`, 'utf8');
  const relativeEpisode = path.relative(renderWorkerDir, episodePath).replaceAll('\\', '/');
  console.log(`recompiled ${topicId}: ${String(scenes.length)} scene(s) -> ${relativeEpisode}`);
  console.log(`stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out out/render --name ${stem} --stills ${frames.join(',')} --stills-only`);
  console.log(`video: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out out/render --name ${stem} --stills ${frames.join(',')}`);
}

async function main(): Promise<void> {
  const target = optionValue('--topic');
  const rawSeed = optionValue('--seed');
  const seed = rawSeed === undefined ? undefined : Number(rawSeed);
  if (seed !== undefined && !Number.isFinite(seed)) throw new Error('--seed must be a number');
  const artifactsRoot = optionValue('--artifacts') ?? path.join(renderWorkerDir, 'out/lab-beat/topics');
  const topics =
    target === undefined
      ? (await readdir(artifactsRoot, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
      : [target];
  for (const topic of topics) await recompile(topic, seed === undefined ? undefined : Math.trunc(seed));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
