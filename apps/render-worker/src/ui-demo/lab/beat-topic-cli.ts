import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { topicBriefSchema } from '@peertoreel/contracts';
import { runTopicPipeline } from '../pipeline/run.js';
import { tokensOf } from '../pipeline/context.js';
import {
  labDir,
  loadCredentials,
  optionValue,
  renderWorkerDir,
} from '../pipeline/support.js';

/**
 * Topic -> beats -> architect -> detailer -> critic -> episode.
 *
 *   ui:beat-run --topic smoke-test [--seed 7] [--think] [--duration 4]
 */
async function main(): Promise<void> {
  const topicArg = optionValue('--topic') ?? 'spam-calls';
  const seed = Number(optionValue('--seed') ?? 7);
  const think = process.argv.includes('--think');
  const durationSec = Number(optionValue('--duration') ?? 4);
  const outRoot = optionValue('--out') ?? path.join(renderWorkerDir, 'out/lab-beat/topics');
  if (!Number.isFinite(seed)) throw new Error('--seed must be a number');
  if (!Number.isFinite(durationSec) || durationSec < 2 || durationSec > 12) {
    throw new Error('--duration must be 2..12 seconds');
  }

  const topicPath = topicArg.endsWith('.json')
    ? path.resolve(process.cwd(), topicArg)
    : path.join(labDir, 'topics', `${topicArg}.topic.json`);
  const topic = topicBriefSchema.parse(JSON.parse(await readFile(topicPath, 'utf8')) as unknown);
  const credentials = await loadCredentials();

  const result = await runTopicPipeline(topic, {
    seed: Math.trunc(seed),
    think,
    durationSec,
    outRoot,
    credentials,
  });

  const relativeEpisode = path.relative(renderWorkerDir, result.episodePath).replaceAll('\\', '/');
  const relativeRender = path.relative(renderWorkerDir, path.join(result.seriesDir, 'render')).replaceAll('\\', '/');
  console.log(
    `pipeline ${think ? 'think' : 'normal'} / ${topic.id}: ${String(result.elapsedSec)}s, beats=${String(
      result.beats.length,
    )}, critic=${result.critic.verdict} (${String(result.criticRounds)} round(s)), tokens=${String(tokensOf(result.usage.total))}`,
  );
  console.log(`report: ${result.reportPath}`);
  console.log(`episode: ${result.episodePath}`);
  console.log(`stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out ${relativeRender} --stills ${result.frames.join(',')} --stills-only`);
  console.log(`video: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out ${relativeRender} --stills ${result.frames.join(',')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
