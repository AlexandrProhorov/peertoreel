import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { assemblyKey } from '../scene-kit/assemblies/assembly.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  ASSEMBLY_BRIEFS,
  assemblyChoiceSchema,
  assemblyPrompt,
  buildAssemblyFrames,
  choiceIssues,
  type AssemblyChoice,
  type AssemblyFrame,
} from './assemblies-experiment.js';

const OUT = 'out/lab-assemblies';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;
const ATTEMPTS = 2;
const TEMPERATURE = 0.7;
const MAX_COST_USD = 0.02;
const REPLAY = process.argv.includes('--replay');

const briefPlanSchema = z.object({
  brief: z.string(),
  choice: assemblyChoiceSchema.nullable(),
  retries: z.number().int().min(0),
  attempts: z.array(z.string()),
});

const planSchema = z.object({
  items: z.array(briefPlanSchema),
  costUsd: z.number(),
  budgetExceeded: z.boolean(),
});

type BriefPlan = z.infer<typeof briefPlanSchema>;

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

async function collect(
  client: ReturnType<typeof createDeepSeekJsonClient>,
  rates: { input: number; output: number },
): Promise<{ items: BriefPlan[]; cost: number; budgetExceeded: boolean }> {
  const items: BriefPlan[] = [];
  let cost = 0;
  let budgetExceeded = false;

  await mkdir(`${OUT}/raw`, { recursive: true });

  for (const brief of ASSEMBLY_BRIEFS) {
    const prompt = assemblyPrompt(brief);
    let choice: AssemblyChoice | null = null;
    let issues: string[] = [];
    let retries = 0;
    const attempts: string[] = [];

    for (let attempt = 1; attempt <= ATTEMPTS && choice === null; attempt += 1) {
      try {
        const response = await withRetry(() =>
          client.complete({
            system: prompt.system,
            user:
              attempt === 1
                ? prompt.user
                : `${prompt.user}\n\nПрошлые сборки отклонены: ${issues.join('; ')}. Исправь.`,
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
        attempts.push(raw);
        await writeFile(`${OUT}/raw/${brief.id}-${String(attempt)}.json`, raw, 'utf8');

        const parsed = assemblyChoiceSchema.parse(parseJsonResponse(raw));
        const problems = choiceIssues(parsed, brief);
        if (problems.length > 0) {
          issues = problems;
          retries += 1;
          continue;
        }

        choice = parsed;
      } catch (error: unknown) {
        issues = [describe(error)];
        retries += 1;
      }
    }

    items.push({ brief: brief.id, choice, retries, attempts });

    const keys =
      choice === null
        ? `rejected (${issues.join('; ')})`
        : choice.assemblies
            .map((assembly) => assemblyKey(assembly, brief.slots.items.length))
            .join(' | ');
    console.log(`${brief.id}: ${keys}`);

    if (budgetExceeded) break;
  }

  return { items, cost, budgetExceeded };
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
          maxTokens: 600,
        });
  const rates =
    config === null
      ? { input: 0, output: 0 }
      : { input: config.rates.inputUsdPerMtok, output: config.rates.outputUsdPerMtok };

  let items: BriefPlan[];
  let cost: number;
  let budgetExceeded: boolean;

  if (REPLAY) {
    const plan = planSchema.parse(
      JSON.parse(await readFile(`${OUT}/plan.json`, 'utf8')) as unknown,
    );
    items = plan.items;
    cost = plan.costUsd;
    budgetExceeded = plan.budgetExceeded;
  } else {
    if (client === null) throw new Error('client is required outside replay mode');
    const collected = await collect(client, rates);
    items = collected.items;
    cost = collected.cost;
    budgetExceeded = collected.budgetExceeded;

    await writeFile(
      `${OUT}/plan.json`,
      `${JSON.stringify({ items, costUsd: cost, budgetExceeded }, null, 2)}\n`,
      'utf8',
    );
  }

  const frames: AssemblyFrame[] = [];
  for (const item of items) {
    if (item.choice === null) continue;
    const brief = ASSEMBLY_BRIEFS.find((entry) => entry.id === item.brief);
    if (brief === undefined) throw new Error(`unknown brief ${item.brief}`);
    frames.push(...buildAssemblyFrames(item.choice, brief));
  }

  const text = ASSEMBLY_BRIEFS.map((brief) => {
    const pair = frames.filter((frame) => frame.brief === brief.id);
    const [first, second] = pair;

    return {
      brief: brief.id,
      frames: pair.length,
      sameText:
        first !== undefined &&
        second !== undefined &&
        JSON.stringify(first.texts) === JSON.stringify(second.texts),
    };
  });

  const stills = frames.map(
    (_, index) => index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75),
  );
  const broken = frames.flatMap((frame) =>
    frame.issues.map((issue) => `${frame.brief}/${frame.key}: ${issue}`),
  );

  const scenes = frames.map((frame) => ({
    id: `${frame.brief}-${String(frame.index)}`,
    device: 'tree' as const,
    anchor: 'auto' as const,
    scale: 'full' as const,
    align: 'start' as const,
    durationSec: DURATION_SEC,
    revealSec: 0.4,
    narration: `${frame.brief}: ${frame.key}`,
    themeId: 'studio-dark',
    tree: frame.tree,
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
        experiment: 'assemblies',
        costUsd: cost,
        budgetExceeded,
        budgetUsd: MAX_COST_USD,
        items: items.map((item) => ({
          brief: item.brief,
          retries: item.retries,
          assemblies: item.choice?.assemblies ?? null,
        })),
        text,
        frames: frames.map((frame) => ({
          brief: frame.brief,
          key: frame.key,
          issues: frame.issues,
        })),
        stills,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `assemblies: ${String(frames.length)} frame(s), ${String(items.filter((item) => item.choice !== null).length)}/${String(ASSEMBLY_BRIEFS.length)} briefs, $${cost.toFixed(4)} of $${String(MAX_COST_USD)}`,
  );
  console.log(`summary: ${OUT}/summary.json`);
  console.log(`lint: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode.json`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode.json --out ${OUT}/render --stills ${stills.join(',')} --stills-only`,
  );

  const wrongText = text.filter((entry) => !entry.sameText);
  if (wrongText.length > 0) {
    throw new Error(
      wrongText
        .map((entry) => `${entry.brief}: two assemblies do not show the same text`)
        .join(' | '),
    );
  }
  if (frames.length !== ASSEMBLY_BRIEFS.length * 2) {
    throw new Error(
      `expected ${String(ASSEMBLY_BRIEFS.length * 2)} frames, got ${String(frames.length)}`,
    );
  }
  if (broken.length > 0) {
    throw new Error(broken.join(' | '));
  }
}

void main();
