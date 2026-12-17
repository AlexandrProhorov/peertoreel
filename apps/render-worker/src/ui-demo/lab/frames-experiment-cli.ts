import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { compileFrame, frameKey, framePlacementSchema } from '../scene-kit/forms/frame-spec.js';
import { formCompositionSchema } from '../scene-kit/forms/spec.js';
import { treeIssues } from '../scene-kit/tree/schema.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  FRAME_BRIEFS,
  frameChoiceSchema,
  frameExperimentIssues,
  framePrompt,
  summarizeFrames,
  type FrameChoice,
  type FrameSample,
} from './frames-experiment.js';

const OUT = 'out/lab-frames-experiment';
const RUNS = 6;
const ATTEMPTS = 2;
const TEMPERATURE = 0.7;
const MAX_COST_USD = 0.02;
const REPLAY = process.argv.includes('--replay');
const ALL = process.argv.includes('--all');
const CHUNK = 12;
const SCENE_FRAMES = 3 * SCENE_FPS;

const sampleSchema = z.object({
  brief: z.string(),
  composition: formCompositionSchema.nullable(),
  placement: framePlacementSchema.nullable(),
  valid: z.boolean(),
  issues: z.array(z.string()),
  rejections: z.array(z.string()),
  retries: z.number().int().min(0),
});

const planSchema = z.object({
  samples: z.array(sampleSchema),
  costUsd: z.number(),
  budgetExceeded: z.boolean(),
});

function describe(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '$'}: ${issue.message}`)
      .join('; ');
  }

  return error instanceof Error ? error.message : String(error);
}

function withRetry<T>(call: () => Promise<T>): Promise<T> {
  const run = async (attempt: number): Promise<T> => {
    try {
      return await call();
    } catch (error: unknown) {
      if (attempt >= 3) throw error;
      await delay(400 * attempt);

      return run(attempt + 1);
    }
  };

  return run(1);
}

async function collectSamples(
  client: ReturnType<typeof createDeepSeekJsonClient>,
  rates: { input: number; output: number },
): Promise<{ samples: FrameSample[]; cost: number; budgetExceeded: boolean }> {
  const samples: FrameSample[] = [];
  let cost = 0;
  let budgetExceeded = false;

  for (const brief of FRAME_BRIEFS) {
    const prompt = framePrompt(brief);

    for (let run = 1; run <= RUNS; run += 1) {
      let choice: FrameChoice | null = null;
      let issues: string[] = [];
      const rejections: string[] = [];
      let attemptsUsed = 0;

      for (let attempt = 1; attempt <= ATTEMPTS && choice === null; attempt += 1) {
        attemptsUsed = attempt;

        try {
          const response = await withRetry(() =>
            client.complete({
              system: prompt.system,
              user:
                attempt === 1
                  ? prompt.user
                  : `${prompt.user}\n\nПрошлый кадр отклонён: ${issues.join('; ')}. Исправь.`,
              temperature: TEMPERATURE,
            }),
          );

          cost +=
            (response.usage.promptTokens / 1_000_000) * rates.input +
            (response.usage.completionTokens / 1_000_000) * rates.output;

          if (cost >= MAX_COST_USD) {
            budgetExceeded = true;
            break;
          }

          const raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
          await mkdir(`${OUT}/samples`, { recursive: true });
          await writeFile(
            `${OUT}/samples/${brief.id}-${String(run)}-${String(attempt)}.raw.json`,
            raw,
            'utf8',
          );

          const parsed = frameChoiceSchema.parse(parseJsonResponse(raw));
          const problems = frameExperimentIssues(parsed, brief.slots);
          if (problems.length > 0) {
            issues = problems;
            rejections.push(issues.join('; '));
            continue;
          }

          choice = parsed;
        } catch (error: unknown) {
          issues = [describe(error)];
          rejections.push(issues.join('; '));
        }
      }

      samples.push({
        brief: brief.id,
        composition: choice?.composition ?? null,
        placement: choice?.placement ?? null,
        valid: choice !== null,
        issues: choice === null ? issues : [],
        rejections,
        retries: Math.max(0, attemptsUsed - 1),
      });

      const label =
        choice === null
          ? `rejected (${issues.join('; ')})`
          : frameKey({ composition: choice.composition, placement: choice.placement });
      console.log(`${brief.id} ${String(run)}/${String(RUNS)}: ${label}`);

      if (budgetExceeded) break;
    }

    if (budgetExceeded) break;
  }

  return { samples, cost, budgetExceeded };
}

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
          maxTokens: 400,
        });
  const rates =
    config === null
      ? { input: 0, output: 0 }
      : { input: config.rates.inputUsdPerMtok, output: config.rates.outputUsdPerMtok };

  let samples: FrameSample[];
  let cost: number;
  let budgetExceeded: boolean;

  if (REPLAY) {
    const plan = planSchema.parse(
      JSON.parse(await readFile(`${OUT}/plan.json`, 'utf8')) as unknown,
    );
    samples = plan.samples;
    cost = plan.costUsd;
    budgetExceeded = plan.budgetExceeded;
  } else {
    if (client === null) throw new Error('client is required outside replay mode');
    const collected = await collectSamples(client, rates);
    samples = collected.samples;
    cost = collected.cost;
    budgetExceeded = collected.budgetExceeded;

    await writeFile(
      `${OUT}/plan.json`,
      `${JSON.stringify({ samples, costUsd: cost, budgetExceeded }, null, 2)}\n`,
      'utf8',
    );
  }

  const valid = samples.filter(
    (
      sample,
    ): sample is FrameSample & {
      composition: NonNullable<FrameSample['composition']>;
      placement: NonNullable<FrameSample['placement']>;
    } => sample.valid && sample.composition !== null && sample.placement !== null,
  );
  const unique = new Map<string, (typeof valid)[number]>();
  for (const sample of valid) {
    const key = `${sample.brief}:${frameKey(sample)}`;
    if (!unique.has(key)) unique.set(key, sample);
  }

  const selected = ALL ? valid : [...unique.values()];
  const frames = selected.flatMap((sample) => {
    const brief = FRAME_BRIEFS.find((entry) => entry.id === sample.brief);
    if (brief === undefined) throw new Error(`unknown brief ${sample.brief}`);

    const built = compileFrame(
      { composition: sample.composition, placement: sample.placement },
      brief.slots,
      brief.caption,
    );

    return [{ ...built, brief: sample.brief, issues: treeIssues(built.tree) }];
  });
  const broken = frames.filter((entry) => entry.issues.length > 0);

  const episodes: Array<{ file: string; stills: number[]; renderDir: string }> = [];
  if (frames.length > CHUNK) {
    await unlink(`${OUT}/episode.json`).catch(() => undefined);
  }
  const chunks: typeof frames[] = [];
  for (let index = 0; index < frames.length; index += CHUNK) {
    chunks.push(frames.slice(index, index + CHUNK));
  }

  for (const [chunkIndex, cases] of chunks.entries()) {
    const id = String(chunkIndex + 1).padStart(2, '0');
    const file = chunks.length === 1 ? `${OUT}/episode.json` : `${OUT}/episode-${id}.json`;
    const scenes = cases.map((entry, localIndex) => ({
      id: `${entry.brief}-${String(localIndex)}`,
      device: 'tree' as const,
      anchor: 'auto' as const,
      scale: 'full' as const,
      align: 'start' as const,
      durationSec: 3,
      revealSec: 0.4,
      narration: `${entry.brief}: ${entry.key}`,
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

    episodes.push({
      file,
      renderDir: chunks.length === 1 ? `${OUT}/render` : `${OUT}/render-${id}`,
      stills: cases.map(
        (_, localIndex) => localIndex * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
      ),
    });
  }

  const summary = summarizeFrames(samples, cost, budgetExceeded);
  const perBrief = FRAME_BRIEFS.map((brief) => {
    const briefSamples = samples.filter((sample) => sample.brief === brief.id);

    return {
      brief: brief.id,
      samples: briefSamples.length,
      valid: briefSamples.filter((sample) => sample.valid).length,
      retries: briefSamples.reduce((total, sample) => total + sample.retries, 0),
      keys: briefSamples.flatMap((sample) =>
        sample.composition === null || sample.placement === null
          ? []
          : [frameKey({ composition: sample.composition, placement: sample.placement })],
      ),
      rejections: briefSamples.flatMap((sample) => sample.rejections),
    };
  });

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'frames-placement',
        costUsd: cost,
        budgetExceeded,
        budgetUsd: MAX_COST_USD,
        runsPerBrief: RUNS,
        mode: ALL ? 'all' : 'unique',
        rendered: frames.length,
        uniqueFrames: unique.size,
        perBrief,
        frames: frames.map((entry) => ({
          brief: entry.brief,
          key: entry.key,
          issues: entry.issues,
        })),
        episodes,
        samples: summary,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `frames experiment: ${String(frames.length)} frame(s), ${String(summary.valid)}/${String(summary.runs)} valid, ${String(unique.size)} unique, $${cost.toFixed(4)} of $${String(MAX_COST_USD)}`,
  );
  console.log(`summary: ${OUT}/summary.json`);
  for (const episode of episodes) {
    console.log(
      `lint ${episode.file}: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${episode.file} --json`,
    );
    console.log(
      `stills ${episode.file}: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${episode.file} --out ${episode.renderDir} --stills ${episode.stills.join(',')} --stills-only`,
    );
  }

  if (broken.length > 0) {
    throw new Error(
      broken.map((entry) => `${entry.brief}/${entry.key}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
