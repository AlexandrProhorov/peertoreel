import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { compileFrame, type FrameSpec } from '../scene-kit/forms/frame-spec.js';
import { adjacentRepeats, frameSpot, orderSeries } from '../scene-kit/forms/series.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  SERIES_BRIEF,
  SERIES_LENGTH,
  seriesChoiceSchema,
  seriesFrameIssues,
  seriesPrompt,
  summarizeSeries,
} from './series-experiment.js';

const OUT = 'out/lab-series';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;
const MAX_COST_USD = 0.02;
const REPLAY = process.argv.includes('--replay');

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../../../../.env', import.meta.url)), quiet: true });
  await mkdir(OUT, { recursive: true });

  const config = REPLAY ? null : parseDeepSeekSvgEnv(process.env);
  const client =
    config === null
      ? null
      : createDeepSeekJsonClient({
          apiKey: config.apiKey,
          ...(config.model === undefined ? {} : { model: config.model }),
          maxTokens: 1200,
        });

  const prompt = seriesPrompt(SERIES_BRIEF);
  let frames: z.infer<typeof seriesChoiceSchema>['frames'];
  let cost = 0;
  let issues: string[][] = [];

  if (REPLAY) {
    frames = seriesChoiceSchema.parse(
      JSON.parse(await readFile(`${OUT}/response.json`, 'utf8')) as unknown,
    ).frames;
  } else {
    if (client === null) throw new Error('client is required outside replay mode');
    const response = await client.complete({
      system: prompt.system,
      user: prompt.user,
      temperature: 0.8,
    });
    const rates = config?.rates ?? { inputUsdPerMtok: 0, outputUsdPerMtok: 0 };
    cost =
      (response.usage.promptTokens / 1_000_000) * rates.inputUsdPerMtok +
      (response.usage.completionTokens / 1_000_000) * rates.outputUsdPerMtok;

    const raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
    await writeFile(`${OUT}/raw.json`, raw, 'utf8');
    await writeFile(`${OUT}/response.json`, raw, 'utf8');

    frames = seriesChoiceSchema.parse(parseJsonResponse(raw)).frames;
    issues = seriesFrameIssues(frames, SERIES_BRIEF.slots);

    const bad = issues.flat().slice(0, 4);
    if (bad.length > 0) {
      const retry = await client.complete({
        system: prompt.system,
        user: `${prompt.user}\n\nЧасть кадров отклонена: ${bad.join('; ')}. Исправь и верни всю серию.`,
        temperature: 0.8,
      });
      cost +=
        (retry.usage.promptTokens / 1_000_000) * rates.inputUsdPerMtok +
        (retry.usage.completionTokens / 1_000_000) * rates.outputUsdPerMtok;
      const retryRaw = retry.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
      await writeFile(`${OUT}/retry.json`, retryRaw, 'utf8');
      frames = seriesChoiceSchema.parse(parseJsonResponse(retryRaw)).frames;
      issues = seriesFrameIssues(frames, SERIES_BRIEF.slots);
    }
  }

  issues = seriesFrameIssues(frames, SERIES_BRIEF.slots);

  const valid = frames.flatMap((frame, index) =>
    (issues[index] ?? []).length === 0
      ? [{ frame, spec: { composition: frame.composition, placement: frame.placement } as FrameSpec }]
      : [],
  );

  const ordered = orderSeries(valid, (entry) => frameSpot(entry.spec));
  const cases = ordered.map((entry) => {
    const built = compileFrame(entry.spec, SERIES_BRIEF.slots, SERIES_BRIEF.caption);

    return {
      key: built.key,
      spot: frameSpot(entry.spec),
      tree: built.tree,
      issues: treeIssues(built.tree),
    };
  });
  const broken = cases.filter((entry) => entry.issues.length > 0);
  const stills = cases.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );

  const scenes = cases.map((entry, index) => ({
    id: `series-${String(index)}`,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${SERIES_BRIEF.topic}: ${entry.spot}`,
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

  const summary = summarizeSeries(
    ordered.map((entry) => entry.frame),
    cost,
  );
  const repeats = adjacentRepeats(ordered, (entry) => frameSpot(entry.spec));

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'series',
        costUsd: cost,
        budgetUsd: MAX_COST_USD,
        requested: SERIES_LENGTH,
        valid: summary.valid,
        uniqueSpots: summary.uniqueSpots,
        adjacentRepeats: repeats,
        rejectedFrames: issues.flat(),
        frames: cases.map((entry) => ({ key: entry.key, spot: entry.spot, issues: entry.issues })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `series: ${String(cases.length)} frame(s), ${String(summary.valid)}/${String(SERIES_LENGTH)} valid, ${String(summary.uniqueSpots)} spots, ${String(repeats.length)} adjacent repeat(s), $${cost.toFixed(4)}`,
  );
  console.log(`summary: ${OUT}/summary.json`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) {
    throw new Error(
      broken.map((entry) => `${entry.key}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
