import { copyFile, mkdir, readdir, readFile } from 'node:fs/promises';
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

  const renderDir = path.join(renderWorkerDir, 'out/render');
  await mkdir(renderDir, { recursive: true });
  const baseStem = `${topic.id}-seed${String(Math.trunc(seed))}`;
  const existing = await readdir(renderDir);
  let maxVersion = 0;
  for (const name of existing) {
    if (name === `${baseStem}-episode.json`) maxVersion = Math.max(maxVersion, 1);
    const match = new RegExp(`^${baseStem}-v(\\d+)-episode\\.json$`, 'u').exec(name);
    if (match?.[1] !== undefined) maxVersion = Math.max(maxVersion, Number(match[1]));
  }
  const version = maxVersion + 1;
  const stem = version === 1 ? baseStem : `${baseStem}-v${String(version)}`;
  const renderEpisode = path.join(renderDir, `${stem}-episode.json`);
  const renderReport = path.join(renderDir, `${stem}-report.json`);
  await copyFile(result.episodePath, renderEpisode);
  await copyFile(result.reportPath, renderReport);
  const relativeEpisode = path.relative(renderWorkerDir, renderEpisode).replaceAll('\\', '/');
  console.log(
    `pipeline ${think ? 'think' : 'normal'} / ${topic.id}: ${String(result.elapsedSec)}s, beats=${String(
      result.beats.length,
    )}, critic=${result.critic.verdict} (${String(result.criticRounds)} round(s)), tokens=${String(tokensOf(result.usage.total))}`,
  );
  console.log(`report: ${renderReport}`);
  console.log(`episode: ${renderEpisode}`);
  console.log(`stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out out/render --name ${stem} --stills ${result.frames.join(',')} --stills-only`);
  console.log(`video: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out out/render --name ${stem} --stills ${result.frames.join(',')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
