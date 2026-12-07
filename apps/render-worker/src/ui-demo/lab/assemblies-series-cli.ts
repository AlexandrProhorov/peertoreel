import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from '../../provider-config.js';
import { SCENE_FPS } from '../../video-target.js';
import { assemblySpecSchema, type AssemblySpec } from '../scene-kit/assemblies/assembly.js';
import { assignAssemblies, measureSeries } from '../scene-kit/assemblies/series.js';
import { visualKey } from '../scene-kit/assemblies/variants.js';
import { parseJsonResponse } from '../tolerant-json.js';
import {
  SERIES_BRIEFS,
  buildSeriesFrame,
  seriesChoiceIssues,
  seriesChoiceSchema,
  seriesPrompt,
  type SeriesFrame,
} from './assemblies-series.js';

const OUT = 'out/lab-assemblies-series';
const DURATION_SEC = 3;
const SCENE_FRAMES = DURATION_SEC * SCENE_FPS;
const ATTEMPTS = 2;
const TEMPERATURE = 0.7;
const MAX_COST_USD = 0.01;
const SEED = 2026;
const REPLAY = process.argv.includes('--replay');
const CODE_ONLY = process.argv.includes('--code-only');
const STILL_INDEXES = [0, 2, 4, 6, 8];

const modelItemSchema = z.object({
  brief: z.string(),
  spec: assemblySpecSchema.nullable(),
  retries: z.number().int().min(0),
  attempts: z.array(z.string()),
});

const planSchema = z.object({
  items: z.array(modelItemSchema),
  costUsd: z.number(),
  budgetExceeded: z.boolean(),
});

type ModelItem = z.infer<typeof modelItemSchema>;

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

async function collectModel(
  client: ReturnType<typeof createDeepSeekJsonClient>,
  rates: { input: number; output: number },
): Promise<{ items: ModelItem[]; cost: number; budgetExceeded: boolean }> {
  const items: ModelItem[] = [];
  let cost = 0;
  let budgetExceeded = false;
  let previous: AssemblySpec | undefined;

  await mkdir(`${OUT}/raw`, { recursive: true });

  for (const brief of SERIES_BRIEFS) {
    const prompt = seriesPrompt(brief, previous);
    let spec: AssemblySpec | null = null;
    let issues: string[] = [];
    let retries = 0;
    const attempts: string[] = [];

    for (let attempt = 1; attempt <= ATTEMPTS && spec === null; attempt += 1) {
      try {
        const response = await withRetry(() =>
          client.complete({
            system: prompt.system,
            user:
              attempt === 1
                ? prompt.user
                : `${prompt.user}\n\nПрошлая запись отклонена: ${issues.join('; ')}. Исправь.`,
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

        const parsed = seriesChoiceSchema.parse(parseJsonResponse(raw));
        const problems = seriesChoiceIssues(parsed, brief);
        if (problems.length > 0) {
          issues = problems;
          retries += 1;
          continue;
        }

        spec = parsed.assembly;
      } catch (error: unknown) {
        issues = [describe(error)];
        retries += 1;
      }
    }

    items.push({ brief: brief.id, spec, retries, attempts });
    if (spec !== null) previous = spec;

    console.log(
      `${brief.id}: ${spec === null ? `rejected (${issues.join('; ')})` : visualKey(spec)}`,
    );

    if (budgetExceeded) break;
  }

  return { items, cost, budgetExceeded };
}

function framesFor(items: readonly ModelItem[]): SeriesFrame[] {
  return items.flatMap((item) => {
    const brief = SERIES_BRIEFS.find((entry) => entry.id === item.brief);
    if (brief === undefined || item.spec === null) return [];

    return [buildSeriesFrame(brief, item.spec)];
  });
}

function codeFrames(): SeriesFrame[] {
  const assignments = assignAssemblies(
    SERIES_BRIEFS.map((brief) => ({
      id: brief.id,
      material: brief.material,
      slots: brief.slots,
    })),
    { seed: SEED, maxPerWindow: 1 },
  );

  return assignments.flatMap((assignment) => {
    const brief = SERIES_BRIEFS.find((entry) => entry.id === assignment.item);
    if (brief === undefined) return [];

    return [buildSeriesFrame(brief, assignment.spec)];
  });
}

async function writeEpisode(file: string, frames: readonly SeriesFrame[]): Promise<void> {
  const scenes = frames.map((frame) => ({
    id: frame.brief,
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
    file,
    `${JSON.stringify(
      { schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes },
      null,
      2,
    )}\n`,
    'utf8',
  );
}

function frameSummary(frames: readonly SeriesFrame[]) {
  return frames.map((frame) => ({
    brief: frame.brief,
    key: frame.key,
    visual: frame.visual,
    issues: frame.issues,
  }));
}

function metricsFor(frames: readonly SeriesFrame[]) {
  return measureSeries(
    frames.map((frame) => ({
      spec: frame.spec,
      count:
        SERIES_BRIEFS.find((brief) => brief.id === frame.brief)?.slots.items.length ?? 0,
    })),
  );
}

function stillsFor(frames: readonly SeriesFrame[]): number[] {
  return STILL_INDEXES.flatMap((index) =>
    index < frames.length ? [index * SCENE_FRAMES + Math.round(SCENE_FRAMES * 0.75)] : [],
  );
}

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../../../../.env', import.meta.url)), quiet: true });
  await mkdir(OUT, { recursive: true });

  const needsModel = !REPLAY && !CODE_ONLY;
  const config = needsModel ? parseDeepSeekSvgEnv(process.env) : null;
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

  let modelItems: ModelItem[] = [];
  let cost = 0;
  let budgetExceeded = false;

  if (REPLAY) {
    const plan = planSchema.parse(
      JSON.parse(await readFile(`${OUT}/plan.json`, 'utf8')) as unknown,
    );
    modelItems = plan.items;
    cost = plan.costUsd;
    budgetExceeded = plan.budgetExceeded;
  } else if (!CODE_ONLY) {
    if (client === null) throw new Error('client is required outside replay mode');
    const collected = await collectModel(client, rates);
    modelItems = collected.items;
    cost = collected.cost;
    budgetExceeded = collected.budgetExceeded;

    await writeFile(
      `${OUT}/plan.json`,
      `${JSON.stringify({ items: modelItems, costUsd: cost, budgetExceeded }, null, 2)}\n`,
      'utf8',
    );
  }

  const modelFrames = CODE_ONLY ? [] : framesFor(modelItems);
  const assignedFrames = codeFrames();

  await writeEpisode(`${OUT}/episode-model.json`, modelFrames);
  await writeEpisode(`${OUT}/episode-code.json`, assignedFrames);

  const modelMetrics = CODE_ONLY ? null : metricsFor(modelFrames);
  const codeMetrics = metricsFor(assignedFrames);
  const modelStills = stillsFor(modelFrames);
  const codeStills = stillsFor(assignedFrames);
  const modelMissing = CODE_ONLY
    ? []
    : SERIES_BRIEFS.filter(
        (brief) => !modelFrames.some((frame) => frame.brief === brief.id),
      ).map((brief) => brief.id);

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        experiment: 'assemblies-series',
        seed: SEED,
        costUsd: cost,
        budgetExceeded,
        budgetUsd: MAX_COST_USD,
        briefs: SERIES_BRIEFS.map((brief) => ({
          id: brief.id,
          material: brief.material,
          units: brief.slots.items.length,
        })),
        arms: {
          ...(CODE_ONLY
            ? {}
            : {
                model: {
                  metrics: modelMetrics,
                  frames: frameSummary(modelFrames),
                  missing: modelMissing,
                  retries: modelItems.reduce((total, item) => total + item.retries, 0),
                  stills: modelStills,
                },
              }),
          code: {
            metrics: codeMetrics,
            frames: frameSummary(assignedFrames),
            stills: codeStills,
          },
        },
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  if (modelMetrics !== null) {
    console.log(
      `model: ${String(modelFrames.length)}/${String(SERIES_BRIEFS.length)} frames, ${String(modelMetrics.uniqueVisual)} visual, ${String(modelMetrics.adjacentVisualRepeats)} adjacent repeats${modelMissing.length === 0 ? '' : `, missing: ${modelMissing.join(', ')}`}`,
    );
  }
  console.log(
    `code: ${String(assignedFrames.length)} frames, ${String(codeMetrics.uniqueVisual)} visual, ${String(codeMetrics.adjacentVisualRepeats)} adjacent repeats`,
  );
  console.log(`cost: $${cost.toFixed(4)} of $${String(MAX_COST_USD)}`);
  console.log(`summary: ${OUT}/summary.json`);
  for (const arm of CODE_ONLY ? ['code'] : ['model', 'code']) {
    console.log(
      `lint ${arm}: pnpm --filter @peertoreel/render-worker ui:lint -- --input ${OUT}/episode-${arm}.json`,
    );
  }
  if (modelStills.length > 0) {
    console.log(
      `stills model: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode-model.json --out ${OUT}/render-model --stills ${modelStills.join(',')} --stills-only`,
    );
  }
  console.log(
    `stills code: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${OUT}/episode-code.json --out ${OUT}/render-code --stills ${codeStills.join(',')} --stills-only`,
  );

  const broken = [...modelFrames, ...assignedFrames].flatMap((frame) =>
    frame.issues.map((issue) => `${frame.brief}/${frame.key}: ${issue}`),
  );
  if (broken.length > 0) throw new Error(broken.join(' | '));
  if (assignedFrames.length !== SERIES_BRIEFS.length) {
    throw new Error(
      `code arm produced ${String(assignedFrames.length)} of ${String(SERIES_BRIEFS.length)} frames`,
    );
  }
}

void main();
