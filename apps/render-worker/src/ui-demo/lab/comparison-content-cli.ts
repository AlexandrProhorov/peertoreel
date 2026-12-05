import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { comparisonSlotsSchema, type ComparisonSlots } from '../scene-kit/relations/comparison.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  COMPARISON_CONTENT_FIXTURES,
  contentCandidates,
  contentIssues,
  contentPrompt,
  lostNumbers,
  summarizeContent,
  type ComparisonContentFixture,
  type ContentSample,
} from './comparison-content.js';
import { buildFrame, comparisonKey, type ComparisonChoice } from './comparison-experiment.js';

const OUT = 'out/lab-comparison-content';
const RUNS = 4;
const ATTEMPTS = 2;
const TEMPERATURE = 0.7;
const MAX_COST_USD = 0.02;
const REPLAY = process.argv.includes('--replay');
const CHUNK = 12;
const SCENE_FRAMES = 3 * SCENE_FPS;

const sampleSchema = z.object({
  fixture: z.string(),
  slots: comparisonSlotsSchema.nullable(),
  valid: z.boolean(),
  issues: z.array(z.string()),
  rejections: z.array(z.string()),
  retries: z.number().int().min(0),
});

const planSchema = z.object({
  fixtures: z.array(
    z.object({
      id: z.string(),
      slots: comparisonSlotsSchema,
      composition: z.string(),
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
): Promise<{ samples: ContentSample[]; cost: number; budgetExceeded: boolean }> {
  const samples: ContentSample[] = [];
  let cost = 0;
  let budgetExceeded = false;

  for (const fixture of COMPARISON_CONTENT_FIXTURES) {
    const prompt = contentPrompt(fixture);

    for (let run = 1; run <= RUNS; run += 1) {
      let slots: ContentSample['slots'] = null;
      let issues: string[] = [];
      const rejections: string[] = [];
      let attemptsUsed = 0;

      for (let attempt = 1; attempt <= ATTEMPTS && slots === null; attempt += 1) {
        attemptsUsed = attempt;

        try {
          const response = await withRetry(() =>
            client.complete({
              system: prompt.system,
              user:
                attempt === 1
                  ? prompt.user
                  : `${prompt.user}\n\nПрошлый ответ отклонён: ${issues.join('; ')}. Исправь.`,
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

          const checked = contentIssues(parseJsonResponse(raw), fixture);
          if (checked.issues.length > 0) {
            issues = checked.issues.map((issue) => `${issue.code}: ${issue.message}`);
            rejections.push(issues.join('; '));
            continue;
          }

          slots = checked.slots;
        } catch (error: unknown) {
          issues = [describe(error)];
          rejections.push(issues.join('; '));
        }
      }

      samples.push({
        fixture: fixture.id,
        slots,
        valid: slots !== null,
        issues: slots === null ? issues : [],
        rejections,
        retries: Math.max(0, attemptsUsed - 1),
      });

      const shape =
        slots === null
          ? `rejected (${issues.join('; ')})`
          : `${String(slots.objects.length)}×${String(slots.criteria.length)} ${slots.criteria
              .map((criterion) => criterion.kind)
              .join('/')}`;
      console.log(
        `${fixture.id} ${String(run)}/${String(RUNS)}: ${shape}${
          rejections.length === 0 ? '' : ` (retry: ${rejections.join(' | ')})`
        }`,
      );

      if (budgetExceeded) break;
    }

    if (budgetExceeded) break;
  }

  return { samples, cost, budgetExceeded };
}

function chooseComposition(slots: ComparisonSlots): ComparisonChoice {
  const candidates = contentCandidates(slots);
  for (const choice of candidates) {
    const built = buildFrame(choice, slots);
    if (built.issues.length === 0) return choice;
  }

  const fallback = candidates[candidates.length - 1];
  if (fallback === undefined) throw new Error('no composition candidate');

  return fallback;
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
          maxTokens: 1200,
        });
  const rates =
    config === null
      ? { input: 0, output: 0 }
      : { input: config.rates.inputUsdPerMtok, output: config.rates.outputUsdPerMtok };

  let samples: ContentSample[];
  let cost: number;
  let budgetExceeded: boolean;
  let fixtures: Array<{
    id: string;
    slots: z.infer<typeof comparisonSlotsSchema>;
    composition: string;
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

    fixtures = COMPARISON_CONTENT_FIXTURES.flatMap((fixture) => {
      const slots = samples.find(
        (sample) => sample.fixture === fixture.id && sample.valid && sample.slots !== null,
      )?.slots;
      if (slots === undefined || slots === null) return [];

      return [{ id: fixture.id, slots, composition: comparisonKey(chooseComposition(slots)) }];
    });

    await writeFile(
      `${OUT}/plan.json`,
      `${JSON.stringify({ fixtures, samples, costUsd: cost, budgetExceeded }, null, 2)}\n`,
      'utf8',
    );
  }

  const frames = samples.flatMap((sample) => {
    if (!sample.valid || sample.slots === null) return [];
    const fixture = COMPARISON_CONTENT_FIXTURES.find((entry) => entry.id === sample.fixture);
    if (fixture === undefined) throw new Error(`unknown fixture ${sample.fixture}`);

    const choice = chooseComposition(sample.slots);
    const built = buildFrame(choice, sample.slots);

    return [
      {
        fixture: fixture.id,
        slots: sample.slots,
        composition: comparisonKey(choice),
        choice,
        tree: built.tree,
        issues: built.issues,
      },
    ];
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
      id: `${entry.fixture}-${String(localIndex)}`,
      device: 'tree' as const,
      durationSec: 3,
      revealSec: 0.4,
      narration: `${entry.fixture}: ${entry.composition}`,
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

  const perFixture = COMPARISON_CONTENT_FIXTURES.map((fixture: ComparisonContentFixture) => {
    const fixtureSamples = samples.filter((sample) => sample.fixture === fixture.id);

    return {
      fixture: fixture.id,
      samples: fixtureSamples.length,
      valid: fixtureSamples.filter((sample) => sample.valid).length,
      retries: fixtureSamples.reduce((total, sample) => total + sample.retries, 0),
      shapes: fixtureSamples.flatMap((sample) =>
        sample.slots === null
          ? []
          : [
              {
                objects: sample.slots.objects.map((object) => object.label),
                criteria: sample.slots.criteria.map(
                  (criterion) => `${criterion.label} (${criterion.kind})`,
                ),
                lostNumbers: lostNumbers(fixture, sample.slots),
              },
            ],
      ),
      issues: fixtureSamples.flatMap((sample) => sample.issues),
      rejections: fixtureSamples.flatMap((sample) => sample.rejections),
    };
  });

  const missingThemes = COMPARISON_CONTENT_FIXTURES.filter(
    (fixture) => !fixtures.some((entry) => entry.id === fixture.id),
  ).map((fixture) => fixture.id);

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'comparison-content',
        costUsd: cost,
        budgetExceeded,
        budgetUsd: MAX_COST_USD,
        runsPerFixture: RUNS,
        missingThemes,
        rendered: frames.length,
        frames: frames.map((entry) => ({
          fixture: entry.fixture,
          composition: entry.composition,
          objects: entry.slots.objects.length,
          criteria: entry.slots.criteria.length,
          issues: entry.issues,
        })),
        perFixture,
        episodes,
        samples: summarizeContent(samples, cost, budgetExceeded),
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `comparison content: ${String(frames.length)} frame(s), ${String(samples.filter((s) => s.valid).length)}/${String(samples.length)} valid, $${cost.toFixed(4)} of $${String(MAX_COST_USD)}`,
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

  if (missingThemes.length > 0) {
    throw new Error(
      `${missingThemes.join(', ')}: no valid content after ${String(RUNS)} run(s); see ${OUT}/summary.json`,
    );
  }

  if (broken.length > 0) {
    throw new Error(
      broken.map((entry) => `${entry.fixture}: ${entry.issues.join('; ')}`).join(' | '),
    );
  }
}

void main();
