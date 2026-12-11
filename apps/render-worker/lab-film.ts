import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from './src/provider-config.js';
import {
  buildChat,
  buildComparison,
  buildPushList,
} from './src/ui-demo/scene-kit/frames/build.js';
import { filmPlanSchema, type FilmPlan } from './src/ui-demo/scene-kit/film/plan.js';
import { assignVariation, filmPlanIssues } from './src/ui-demo/scene-kit/film/variation.js';
import { frameIssues } from './src/ui-demo/scene-kit/tree/frames.js';
import { treeIssues, type TreeNode, type TreeVariation } from './src/ui-demo/scene-kit/tree/schema.js';
import { parseJsonResponse } from './src/ui-demo/tolerant-json.js';

/**
 * Film laboratory: the model writes frames and slots, the code builds trees.
 *
 * Variation is assigned from a seed, not offered as an option: the model
 * ignored optional axes, so the code owns them and the contract checks the
 * result.
 */

const OUT = 'out/lab-film-2026-11-28';
const ATTEMPTS = 3;
const TEMPERATURE = 0.85;
const TOPIC = {
  slug: 'subscription',
  title: 'Первый месяц бесплатно, затем 990 ₽/мес',
  brief:
    'Показать, что бесплатный месяц — это отсрочка платежа. Числа: 0 ₽ первый месяц, 990 ₽ со второго, за год 10 890 ₽.',
};

const PLAN_SYSTEM = `Ты планируешь короткий вертикальный фильм из 3–5 кадров.
Доступные кадры и их слоты:
- chat: {"title": "...", "messages": [{"from": "client"|"support", "text": "..."}]} — 2–5 сообщений.
- push-list: {"title": "..."?, "items": [{"title": "...", "note": "..."?, "icon": "<имя>"?}], "accentIndex": 0..3?} — 2–4 пуша.
  Имена иконок: owl, panda, ledger, candy, crystal-ball, framed-picture, airplane, envelope, coin, full-moon, red-heart.
- comparison: {"title": "..."?, "left": {"label","value"}, "right": {"label","value"}, "accent": "left"|"right"}.

Правила:
- 3–5 кадров, один тип не идёт дважды подряд;
- каждый кадр — одна мысль, не пересказ предыдущего;
- text ≤ 140, title ≤ 40, note ≤ 60, value ≤ 16, label ≤ 24;
- id латиницей, уникальные; intent и narration обязательны.

Ответ — только JSON:
{"title": "...", "frames": [{"id","frame","intent","narration","slots": {...}}]}`;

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

function describe(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '$'}: ${issue.message}`)
      .join('; ');
  }
  return error instanceof Error ? error.message : String(error);
}

function buildTree(frame: FilmPlan['frames'][number], variation: TreeVariation): TreeNode {
  switch (frame.frame) {
    case 'chat':
      return buildChat(frame.slots, variation);
    case 'push-list':
      return buildPushList(frame.slots);
    case 'comparison':
      return buildComparison(frame.slots);
  }
}

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
  const config = parseDeepSeekSvgEnv(process.env);
  const client = createDeepSeekJsonClient({
    apiKey: config.apiKey,
    ...(config.model === undefined ? {} : { model: config.model }),
    maxTokens: 4000,
  });

  await mkdir(OUT, { recursive: true });

  let cost = 0;
  let plan: FilmPlan | null = null;
  let planError = '';

  for (let attempt = 1; attempt <= ATTEMPTS && plan === null; attempt += 1) {
    try {
      const response = await withRetry(() =>
        client.complete({
          system: PLAN_SYSTEM,
          user: `Тема: ${TOPIC.title}\n\n${TOPIC.brief}${planError === '' ? '' : `\n\nПрошлый план отклонён: ${planError}. Исправь.`}`,
          temperature: TEMPERATURE,
        }),
      );

      cost +=
        (response.usage.promptTokens / 1_000_000) * config.rates.inputUsdPerMtok +
        (response.usage.completionTokens / 1_000_000) * config.rates.outputUsdPerMtok;

      const raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
      await writeFile(`${OUT}/plan-attempt-${String(attempt)}.raw.json`, raw, 'utf8');

      const parsed = filmPlanSchema.parse(parseJsonResponse(raw));
      const issues = filmPlanIssues(parsed.frames.map((frame) => frame.frame));
      if (issues.length > 0) {
        planError = issues.join('; ');
        continue;
      }
      plan = parsed;
    } catch (error: unknown) {
      planError = describe(error);
    }
  }

  if (plan === null) throw new Error(`plan: ${planError}`);

  await writeFile(`${OUT}/plan.json`, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');

  const variations = assignVariation(
    plan.frames.map((frame) => frame.frame),
    `${TOPIC.slug}-2026-11-28`,
  );

  const scenes: unknown[] = [];

  for (const [index, frame] of plan.frames.entries()) {
    const variation = variations[index] ?? {};
    const tree = buildTree(frame, variation);
    const issues = [
      ...treeIssues(tree),
      ...frameIssues(tree, frame.frame, variation),
    ];

    if (issues.length > 0) {
      throw new Error(`${frame.id}: builder broke its own contract: ${issues.join('; ')}`);
    }

    await mkdir(`${OUT}/${frame.id}`, { recursive: true });
    await writeFile(`${OUT}/${frame.id}/tree.json`, `${JSON.stringify(tree, null, 2)}\n`, 'utf8');

    scenes.push({
      id: frame.id,
      device: 'tree',
      frame: frame.frame,
      variation,
      durationSec: 5,
      revealSec: 1,
      narration: frame.narration,
      themeId: 'studio-dark',
      tree,
    });

    console.log(`${frame.id}: ${frame.frame} ${JSON.stringify(variation)}`);
  }

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify({ schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes }, null, 2)}\n`,
    'utf8',
  );
  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify({ topic: TOPIC.slug, frames: plan.frames.length, costUsd: cost }, null, 2)}\n`,
    'utf8',
  );

  console.log(`frames: ${String(plan.frames.length)}, $${cost.toFixed(4)}`);
}

void main();
