import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import {
  DIALOGUE_PRESET_IDS,
  dialogueCompositionSchema,
  dialogueSlotsSchema,
  type DialogueComposition,
  type DialoguePresetId,
} from '../scene-kit/relations/dialogue.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  BASELINES,
  buildFrame,
  buildPrompt,
  compositionFamily,
  compositionKey,
  dialogueChoiceSchema,
  experimentIssues,
  summarize,
  CONTENT_SLOTS,
  type ContentId,
  type DialogueChoice,
  type SampleRecord,
} from './dialogue-experiment.js';

/**
 * R2 experiment runner: fixed dialogue, model chooses the third composition.
 *
 * Writes the three trees, the episode and the sample distribution. `--replay`
 * rebuilds everything from saved choices without a model or an API key.
 */

const DEFAULT_RUNS = 6;
const TEMPERATURE = 0.8;
const ATTEMPTS = 2;

const REPLAY = process.argv.includes('--replay');

function contentId(value: string): ContentId {
  if (value in CONTENT_SLOTS) return value as ContentId;
  throw new Error(
    `--content must be one of ${Object.keys(CONTENT_SLOTS).join(', ')}, got "${value}"`,
  );
}

const CONTENT = contentId(
  process.argv.find((argument) => argument.startsWith('--content='))?.slice('--content='.length) ??
    'long',
);
const OUT = CONTENT === 'long' ? 'out/lab-dialogue' : `out/lab-dialogue-${CONTENT}`;
const RUNS = Number(
  process.argv.find((argument) => argument.startsWith('--runs='))?.slice('--runs='.length) ??
    DEFAULT_RUNS,
);

interface PlannedFrame {
  readonly id: string;
  readonly label: string;
  readonly preset: DialoguePresetId;
  readonly composition: DialogueComposition;
}

const planSchema = z.object({
  slots: dialogueSlotsSchema,
  frames: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        preset: z.enum(DIALOGUE_PRESET_IDS),
        composition: dialogueCompositionSchema,
      }),
    )
    .length(3),
});

const sampleSchema = z.object({
  index: z.number().int().min(1),
  choice: dialogueChoiceSchema.nullable(),
  valid: z.boolean(),
  issues: z.array(z.string()),
  retries: z.number().int().min(0),
});

const samplesFileSchema = z.object({
  runs: z.number().int().min(0),
  costUsd: z.number(),
  samples: z.array(sampleSchema),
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

async function writeSamples(samples: readonly SampleRecord[], cost: number): Promise<void> {
  await writeFile(
    `${OUT}/samples.json`,
    `${JSON.stringify({ runs: samples.length, costUsd: cost, samples }, null, 2)}\n`,
    'utf8',
  );
}

async function collectSamples(
  client: ReturnType<typeof createDeepSeekJsonClient>,
  rates: { input: number; output: number },
  slots: z.infer<typeof dialogueSlotsSchema>,
): Promise<{ samples: SampleRecord[]; cost: number }> {
  const prompt = buildPrompt(slots);
  const samples: SampleRecord[] = [];
  let cost = 0;

  for (let index = 1; index <= RUNS; index += 1) {
    let choice: DialogueChoice | null = null;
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

        const raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
        await mkdir(`${OUT}/samples`, { recursive: true });
        await writeFile(`${OUT}/samples/attempt-${String(index)}-${String(attempt)}.raw.json`, raw, 'utf8');

        const parsed = dialogueChoiceSchema.parse(parseJsonResponse(raw));
        const problems = experimentIssues(parsed, slots);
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
      index,
      choice,
      valid: choice !== null,
      issues: choice === null ? issues : [],
      retries: Math.max(0, attemptsUsed - 1),
    });

    console.log(
      `sample ${String(index)}/${String(RUNS)}: ${
        choice === null ? `rejected (${issues.join('; ')})` : compositionKey(choice)
      }`,
    );
  }

  return { samples, cost };
}

async function loadReplay(): Promise<{
  slots: z.infer<typeof dialogueSlotsSchema>;
  frames: PlannedFrame[];
  samples: SampleRecord[];
  cost: number;
}> {
  const plan = planSchema.parse(JSON.parse(await readFile(`${OUT}/plan.json`, 'utf8')) as unknown);
  const stored = samplesFileSchema.parse(
    JSON.parse(await readFile(`${OUT}/samples.json`, 'utf8')) as unknown,
  );

  return { slots: plan.slots, frames: plan.frames, samples: stored.samples, cost: stored.costUsd };
}

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../../../../.env', import.meta.url)), quiet: true });
  await mkdir(OUT, { recursive: true });

  if (!REPLAY && (!Number.isInteger(RUNS) || RUNS < 1)) {
    throw new Error(`--runs must be a positive integer, got ${String(RUNS)}`);
  }


  const config = REPLAY ? null : parseDeepSeekSvgEnv(process.env);
  const client =
    config === null
      ? null
      : createDeepSeekJsonClient({
          apiKey: config.apiKey,
          ...(config.model === undefined ? {} : { model: config.model }),
          maxTokens: 1000,
        });
  const rates =
    config === null
      ? { input: 0, output: 0 }
      : { input: config.rates.inputUsdPerMtok, output: config.rates.outputUsdPerMtok };

  let slots: z.infer<typeof dialogueSlotsSchema>;
  let frames: PlannedFrame[];
  let samples: SampleRecord[];
  let cost: number;

  if (REPLAY) {
    ({ slots, frames, samples, cost } = await loadReplay());
  } else {
    if (client === null) throw new Error('client is required outside replay mode');

    slots = CONTENT_SLOTS[CONTENT];
    const collected = await collectSamples(client, rates, slots);
    samples = collected.samples;
    cost = collected.cost;

    const validChoices = samples
      .filter(
        (sample): sample is SampleRecord & { choice: DialogueChoice } =>
          sample.valid && sample.choice !== null,
      )
      .map((sample) => sample.choice);
    // Prefer the third structural family (participant focus), then any family
    // other than the two baselines, then the first valid sample.
    const third =
      validChoices.find((choice) => compositionFamily(choice) === 'focus') ??
      validChoices.find((choice) => {
        const family = compositionFamily(choice);
        return family !== 'alternating' && family !== 'grouped';
      }) ??
      validChoices[0];

    if (third === undefined) {
      await writeSamples(samples, cost);
      const failed = summarize(samples, cost);
      await writeFile(
        `${OUT}/summary.json`,
        `${JSON.stringify(
          { experiment: 'r2-dialogue-composition', error: 'no valid third composition', samples: failed },
          null,
          2,
        )}\n`,
        'utf8',
      );
      throw new Error(`no valid third composition after ${String(RUNS)} sample(s)`);
    }

    const [baselineA, baselineB] = BASELINES;
    if (baselineA === undefined || baselineB === undefined) {
      throw new Error('two baselines are required');
    }

    frames = [
      { id: 'a', label: 'A', preset: baselineA.preset, composition: baselineA.composition },
      { id: 'b', label: 'B', preset: baselineB.preset, composition: baselineB.composition },
      { id: 'c', label: 'C', preset: third.preset, composition: third.composition },
    ];

    await writeFile(
      `${OUT}/plan.json`,
      `${JSON.stringify({ slots, frames }, null, 2)}\n`,
      'utf8',
    );
    await writeSamples(samples, cost);
  }

  const built = frames.map((frame) => ({
    frame,
    ...buildFrame({ composition: frame.composition, preset: frame.preset }, slots),
  }));

  const scenes = built.map(({ frame, tree }) => ({
    id: frame.id,
    device: 'tree',
    durationSec: 4,
    revealSec: 0.4,
    narration: `Вариант ${frame.label}: ${compositionKey(frame)}`,
    themeId: 'studio-dark',
    tree,
    frame: 'chat' as const,
  }));

  for (const { frame, tree } of built) {
    await mkdir(`${OUT}/${frame.id}`, { recursive: true });
    await writeFile(
      `${OUT}/${frame.id}/tree.json`,
      `${JSON.stringify(tree, null, 2)}\n`,
      'utf8',
    );
  }

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify(
      { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
      null,
      2,
    )}\n`,
    'utf8',
  );

  const sampleSummary = summarize(samples, cost);
  const structural = built.map(({ frame, structural: issues }) => ({
    id: frame.id,
    label: frame.label,
    issues,
  }));
  const passed = structural.filter((entry) => entry.issues.length === 0).length;
  const families = [...new Set(built.map(({ frame }) => compositionFamily(frame)))];

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'r2-dialogue-composition',
        costUsd: cost,
        frames: built.map(({ frame }) => ({
          id: frame.id,
          label: frame.label,
          preset: frame.preset,
          composition: frame.composition,
          key: compositionKey(frame),
          family: compositionFamily(frame),
        })),
        structural: { contract: `${String(passed)}/3`, families, issues: structural },
        fit: 'not measured (R5)',
        readability: 'human review pending',
        samples: sampleSummary,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `R2: A/B/C built, contract ${String(passed)}/3, families=[${families.join(', ')}], samples ${String(sampleSummary.valid)}/${String(sampleSummary.runs)} valid, unique ${String(sampleSummary.unique)}, $${cost.toFixed(4)}`,
  );
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills 60,180,300 --stills-only`,
  );

  if (passed < 3) throw new Error(`contract failed: ${JSON.stringify(structural)}`);
}

void main();
