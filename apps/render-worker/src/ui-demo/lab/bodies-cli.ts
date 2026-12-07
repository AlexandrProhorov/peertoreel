import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  bodyChoiceSchema,
  bodyIssues,
  bodyPrompt,
  buildBodyFrames,
  type BodyChoice,
} from './bodies-experiment.js';

const OUT = 'out/lab-bodies';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../../../../.env', import.meta.url)), quiet: true });
  await mkdir(OUT, { recursive: true });

  const config = parseDeepSeekSvgEnv(process.env);
  const client = createDeepSeekJsonClient({
    apiKey: config.apiKey,
    ...(config.model === undefined ? {} : { model: config.model }),
    maxTokens: 400,
  });
  const prompt = bodyPrompt();

  let response = await client.complete({
    system: prompt.system,
    user: prompt.user,
    temperature: 0.6,
  });
  let cost =
    (response.usage.promptTokens / 1_000_000) * config.rates.inputUsdPerMtok +
    (response.usage.completionTokens / 1_000_000) * config.rates.outputUsdPerMtok;
  let raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
  await writeFile(`${OUT}/raw.json`, raw, 'utf8');

  let choice: BodyChoice = bodyChoiceSchema.parse(parseJsonResponse(raw));
  let issues = bodyIssues(choice);

  if (issues.length > 0) {
    response = await client.complete({
      system: prompt.system,
      user: `${prompt.user}\n\nПрошлый выбор отклонён: ${issues.join('; ')}. Исправь.`,
      temperature: 0.6,
    });
    cost +=
      (response.usage.promptTokens / 1_000_000) * config.rates.inputUsdPerMtok +
      (response.usage.completionTokens / 1_000_000) * config.rates.outputUsdPerMtok;
    raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
    await writeFile(`${OUT}/retry.json`, raw, 'utf8');
    choice = bodyChoiceSchema.parse(parseJsonResponse(raw));
    issues = bodyIssues(choice);
  }

  if (issues.length > 0) throw new Error(issues.join('; '));

  const frames = buildBodyFrames(choice).map((entry) => ({
    ...entry,
    issues: treeIssues(entry.tree),
  }));
  const broken = frames.filter((entry) => entry.issues.length > 0);
  const stills = frames.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );

  const scenes = frames.map((entry, index) => ({
    id: `${entry.unit}-${entry.body}`,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${entry.unit}: ${entry.body}`,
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

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'bodies',
        costUsd: cost,
        choices: choice.choices,
        frames: frames.map((entry) => ({
          unit: entry.unit,
          body: entry.body,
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
    `bodies: ${String(frames.length)} frame(s), ${String(broken.length)} broken, $${cost.toFixed(4)}`,
  );
  console.log(`summary: ${OUT}/summary.json`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  if (broken.length > 0) {
    throw new Error(
      broken.map((entry) => `${entry.unit}/${entry.body}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
