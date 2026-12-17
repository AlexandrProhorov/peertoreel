import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { comparisonSlotsSchema } from '../scene-kit/relations/comparison.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  COMPARISON_FIXTURES,
  buildFrame,
  buildPrompt,
  comparisonChoiceSchema,
  comparisonKey,
  experimentIssues,
  summarize,
  type ComparisonChoice,
  type ComparisonSample,
} from './comparison-experiment.js';

const OUT = 'out/lab-comparison-experiment';
const RUNS = 8;
const ATTEMPTS = 2;
const TEMPERATURE = 0.7;
const MAX_COST_USD = 0.1;
const REPLAY = process.argv.includes('--replay');
const ALL = process.argv.includes('--all');
const CHUNK = 12;
const SCENE_FRAMES = 3 * SCENE_FPS;

const sampleSchema = z.object({
  fixture: z.string(),
  choice: comparisonChoiceSchema.nullable(),
  valid: z.boolean(),
  issues: z.array(z.string()),
  retries: z.number().int().min(0),
});

const planSchema = z.object({
  fixtures: z.array(
    z.object({
      id: z.string(),
      slots: comparisonSlotsSchema,
      choice: comparisonChoiceSchema,
    }),
  ),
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
): Promise<{ samples: ComparisonSample[]; cost: number; budgetExceeded: boolean }> {
  const samples: ComparisonSample[] = [];
  let cost = 0;
  let budgetExceeded = false;

  for (const fixture of COMPARISON_FIXTURES) {
    const prompt = buildPrompt(fixture);

    for (let run = 1; run <= RUNS; run += 1) {
      let choice: ComparisonChoice | null = null;
      let issues: string[] = [];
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
                  : `${prompt.user}\n\nПрошлый выбор отклонён: ${issues.join('; ')}. Исправь.`,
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
            `${OUT}/samples/${fixture.id}-${String(run)}-${String(attempt)}.raw.json`,
            raw,
            'utf8',
          );

          const parsed = comparisonChoiceSchema.parse(parseJsonResponse(raw));
          const problems = experimentIssues(parsed, fixture.slots);
          if (problems.length > 0) {
            issues = problems;
            continue;
          }

          choice = parsed;
        } catch (error: unknown) {
          issues = [describe(error)];
        }
      }

      samples.push({
        fixture: fixture.id,
        choice,
        valid: choice !== null,
        issues: choice === null ? issues : [],
        retries: Math.max(0, attemptsUsed - 1),
      });

      console.log(
        `${fixture.id} ${String(run)}/${String(RUNS)}: ${
          choice === null ? `rejected (${issues.join('; ')})` : comparisonKey(choice)
        }`,
      );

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
          maxTokens: 500,
        });
  const rates =
    config === null
      ? { input: 0, output: 0 }
      : { input: config.rates.inputUsdPerMtok, output: config.rates.outputUsdPerMtok };

  let samples: ComparisonSample[];
  let cost: number;
  let budgetExceeded: boolean;
  let fixtures: Array<{
    id: string;
    slots: z.infer<typeof comparisonSlotsSchema>;
    choice: ComparisonChoice;
  }>;

  if (REPLAY) {
    const plan = planSchema.parse(
      JSON.parse(await readFile(`${OUT}/plan.json`, 'utf8')) as unknown,
    );
    fixtures = plan.fixtures;
    samples = plan.samples;
    cost = plan.costUsd;
    budgetExceeded = plan.budgetExceeded;
  } else {
    if (client === null) throw new Error('client is required outside replay mode');
    const collected = await collectSamples(client, rates);
    samples = collected.samples;
    cost = collected.cost;
    budgetExceeded = collected.budgetExceeded;

    fixtures = COMPARISON_FIXTURES.map((fixture) => {
      const choice = samples.find(
        (sample) => sample.fixture === fixture.id && sample.valid && sample.choice !== null,
      )?.choice;
      if (choice === undefined || choice === null) {
        throw new Error(`${fixture.id}: no valid composition after ${String(RUNS)} run(s)`);
      }

      return { id: fixture.id, slots: fixture.slots, choice };
    });

    await writeFile(
      `${OUT}/plan.json`,
      `${JSON.stringify({ fixtures, samples, costUsd: cost, budgetExceeded }, null, 2)}\n`,
      'utf8',
    );
  }

  const validSamples = samples.filter(
    (sample): sample is ComparisonSample & { choice: ComparisonChoice } =>
      sample.valid && sample.choice !== null,
  );
  const uniqueSamples = new Map<string, ComparisonSample & { choice: ComparisonChoice }>();
  for (const sample of validSamples) {
    const key = comparisonKey(sample.choice);
    if (!uniqueSamples.has(key)) uniqueSamples.set(key, sample);
  }
  const selected = ALL ? validSamples : [...uniqueSamples.values()];
  const rendered = selected.map((sample, index) => {
    const fixture = COMPARISON_FIXTURES.find((entry) => entry.id === sample.fixture);
    if (fixture === undefined) throw new Error(`unknown fixture ${sample.fixture}`);

    return {
      index,
      fixture,
      sample,
      ...buildFrame(sample.choice, fixture.slots),
    };
  });
  const broken = rendered.filter((entry) => entry.issues.length > 0);

  const episodes: Array<{ file: string; stills: number[]; renderDir: string }> = [];
  if (rendered.length > CHUNK) {
    await unlink(`${OUT}/episode.json`).catch(() => undefined);
  }
  const chunks: typeof rendered[] = [];
  for (let index = 0; index < rendered.length; index += CHUNK) {
    chunks.push(rendered.slice(index, index + CHUNK));
  }

  for (const [chunkIndex, cases] of chunks.entries()) {
    const id = String(chunkIndex + 1).padStart(2, '0');
    const file =
      chunks.length === 1 ? `${OUT}/episode.json` : `${OUT}/episode-${id}.json`;
    const scenes = cases.map((entry) => ({
      id: `${entry.fixture.id}-${String(entry.index)}`,
      device: 'tree',
      durationSec: 3,
      revealSec: 0.4,
      narration: `${entry.fixture.id}: ${comparisonKey(entry.sample.choice)}`,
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
        (entry, localIndex) => localIndex * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
      ),
    });
  }

  const summary = summarize(samples, cost, budgetExceeded);
  const perFixture = COMPARISON_FIXTURES.map((fixture) => {
    const fixtureSamples = samples.filter((sample) => sample.fixture === fixture.id);

    return {
      fixture: fixture.id,
      samples: fixtureSamples.length,
      valid: fixtureSamples.filter((sample) => sample.valid).length,
      views: fixtureSamples
        .filter((sample) => sample.choice !== null)
        .map((sample) => sample.choice?.view),
    };
  });

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'comparison-composition',
        costUsd: cost,
        budgetExceeded,
        budgetUsd: MAX_COST_USD,
        runsPerFixture: RUNS,
        mode: ALL ? 'all' : 'unique',
        rendered: rendered.length,
        uniqueCompositions: uniqueSamples.size,
        frames: rendered.map((entry) => ({
          fixture: entry.fixture.id,
          key: comparisonKey(entry.sample.choice),
          issues: entry.issues,
        })),
        perFixture,
        episodes,
        samples: summary,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `comparison experiment: ${String(rendered.length)} frame(s) (${ALL ? 'all samples' : 'unique compositions'}), ${String(uniqueSamples.size)} unique, $${cost.toFixed(4)} of $${String(MAX_COST_USD)}, budgetExceeded=${String(budgetExceeded)}`,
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
      broken.map((entry) => `${entry.fixture.id}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
