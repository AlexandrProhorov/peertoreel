import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { parseDeepSeekSvgEnv } from './src/provider-config.js';
import { comparison, type ComparisonSlots } from './src/ui-demo/scene-kit/relations/comparison.js';
import { dialogue, type DialogueSlots } from './src/ui-demo/scene-kit/relations/dialogue.js';
import { hierarchy, type HierarchySlots } from './src/ui-demo/scene-kit/relations/hierarchy.js';
import { quantity, type QuantitySlots } from './src/ui-demo/scene-kit/relations/quantity.js';
import type { RelationModule } from './src/ui-demo/scene-kit/relations/relation.js';
import { sequence, type SequenceSlots } from './src/ui-demo/scene-kit/relations/sequence.js';
import { set, type SetSlots } from './src/ui-demo/scene-kit/relations/set.js';
import {
  treeIssues,
  type TreeVariation,
  type TreeNode,
} from './src/ui-demo/scene-kit/tree/schema.js';
import { parseJsonResponse } from './src/ui-demo/tolerant-json.js';

/**
 * Relations laboratory: the model picks a relation and fills its slots, the
 * code composes the tree and checks it. The human only chooses the topics.
 *
 * The run measures four things: the contract passes without repair, the counts
 * fit a variant, no source number is lost, and no number is invented. Semantic
 * correctness is judged from the stills, not by this script.
 */

const OUT = 'out/lab-relations';
const ATTEMPTS = 3;
const TEMPERATURE = 0.6;
/** Rebuild episodes from saved plans without calling the model. */
const REPLAY = process.argv.includes('--replay');
/** Run a single topic: `--topic=<slug>`. */
const ONLY_TOPIC = process.argv
  .find((arg) => arg.startsWith('--topic='))
  ?.slice('--topic='.length);

interface Topic {
  readonly slug: string;
  readonly title: string;
  readonly facts: readonly string[];
  readonly expectedNumbers: readonly number[];
}

const TOPICS: readonly Topic[] = [
  {
    slug: 'subscription',
    title: 'Первый месяц бесплатно, затем 990 ₽/мес',
    facts: [
      'первый месяц — 0 ₽',
      'со второго месяца — 990 ₽ в месяц',
      'за год — 10 890 ₽',
      'отмена — до 5 числа',
    ],
    expectedNumbers: [0, 990, 10890, 5],
  },
  {
    slug: 'support-chat',
    title: 'Клиент спорит со списанием за подписку',
    facts: [
      'клиент спрашивает, почему списали 990 ₽',
      'поддержка отвечает: первый месяц был бесплатным, это второй',
      'клиент спрашивает, как отменить',
      'поддержка отвечает: отмена до 5 числа, тогда списаний не будет',
    ],
    expectedNumbers: [990, 5],
  },
  {
    slug: 'tariffs',
    title: 'Два тарифа: Базовый за 490 ₽ и Pro за 990 ₽',
    facts: [
      'Базовый — 490 ₽ в месяц',
      'Pro — 990 ₽ в месяц',
      'в Pro входит всё из Базового',
      'тариф можно сменить в любой момент',
    ],
    expectedNumbers: [490, 990],
  },
];

const RELATION_LIST = `- dialogue — разговор двух сторон. slots: {"title": "...", "messages": [{"from": "client"|"support", "text": "..."}]} — 2–5 реплик.
- set — несколько равных фактов. slots: {"title": "...", "items": [{"title": "...", "note": "...", "icon": "<имя>"}]} — ровно 2, 4 или 6 пунктов.
  Имена иконок: owl, panda, ledger, candy, crystal-ball, framed-picture, airplane, envelope, coin, full-moon, red-heart.
- sequence — шаги по порядку. slots: {"title": "...", "steps": [{"title": "...", "note": "..."}]} — 3–5 шагов.
- comparison — две сопоставимые стороны. slots: {"title": "...", "left": {"label": "...", "value": "..."}, "right": {"label": "...", "value": "..."}, "accent": "left"|"right"} — ровно две стороны.
- quantity — один факт крупно. slots: {"title": "...", "value": "10 890 ₽", "label": "... "} — одно значение и подпись.
- hierarchy — главное и то, что в него входит. slots: {"title": "...", "root": {"title": "...", "note": "..."}, "parts": [{"title": "...", "note": "..."}]} — 2–4 части.`;

function planSystem(topic: Topic): string {
  return `Ты планируешь короткий вертикальный фильм из 3 кадров.
Каждый кадр выражает одну мысль. Выбери отношение, которое ЭТА мысль утверждает, и не подгоняй мысль под отношение.

Отношения:
${RELATION_LIST}

Как выбирать:
- dialogue — две стороны обмениваются репликами. Подходит, когда объяснение естественно идёт разговором. Заголовок — тема кадра, НЕ первая реплика.
- set — 2, 4 или 6 равных пунктов одного рода (цены, факты, пункты списка); порядок не важен. НЕ используй для «что входит», для шагов и для «до/после».
- sequence — 3–5 действий или состояний, которые идут друг за другом; каждый шаг — действие, а не факт.
- comparison — ровно две сопоставимые вещи по одному признаку (цена, срок, тариф). НЕ используй, если сторон больше двух или они не сравнимы.
- quantity — один факт, который стоит показать крупно (одна цена, одна сумма). НЕ используй, если фактов два и больше.
- hierarchy — главное и то, что в него входит («Pro включает Базовый»). НЕ используй для равных пунктов.

Факты темы (не менять, не придумывать новые числа, номера — для поля facts):
${topic.facts.map((fact, index) => `- [${String(index)}] ${fact}`).join('\n')}

Правила:
- ровно 3 кадра и 3 РАЗНЫХ отношения;
- каждый факт используется ровно в одном кадре; перечисли его номер в поле facts кадра;
- не повторяй числа и формулировки между кадрами;
- id латиницей, уникальные; intent и narration обязательны;
- в кадре только факты из списка; числа писать цифрами;
- текст короткий: title ≤ 40, note ≤ 60, реплика ≤ 140.

Ответ — только JSON:
{"title": "...", "frames": [{"id", "relation", "facts": [0, 2], "intent", "narration", "slots": {...}}]}`;
}

const planSchema = z.object({
  title: z.string().min(1).max(80),
  frames: z
    .array(
      z.object({
        id: z
          .string()
          .min(1)
          .max(40)
          .regex(/^[a-z0-9-]+$/u),
        relation: z.enum(['dialogue', 'set', 'sequence', 'comparison', 'quantity', 'hierarchy']),
        facts: z.array(z.number().int().min(0).max(50)).min(1),
        intent: z.string().min(1).max(200),
        narration: z.string().min(1).max(300),
        slots: z.record(z.string(), z.unknown()),
      }),
    )
    .min(2)
    .max(4),
});

type Plan = z.infer<typeof planSchema>;
type Frame = Plan['frames'][number];
type RelationName = Frame['relation'];

interface Composed {
  readonly tree: TreeNode | null;
  readonly variant: string | null;
  readonly issues: string[];
}

function pickVariant<S>(
  relation: RelationModule<S>,
  slots: S,
  variation: TreeVariation = {},
): Composed {
  const issues: string[] = [];

  for (const [name, variant] of Object.entries(relation.variants)) {
    const tree = variant.compose(slots, variation);
    const problems = [...treeIssues(tree), ...relation.contract(tree, variation)];
    if (problems.length === 0) {
      return { tree, variant: name, issues: [] };
    }
    issues.push(`${name}: ${problems.join('; ')}`);
  }

  return { tree: null, variant: null, issues };
}

function composeFrame(frame: Frame): Composed {
  switch (frame.relation) {
    case 'dialogue':
      return pickVariant(dialogue, dialogue.slots.parse(frame.slots) as DialogueSlots);
    case 'set':
      return pickVariant(set, set.slots.parse(frame.slots) as SetSlots);
    case 'sequence':
      return pickVariant(sequence, sequence.slots.parse(frame.slots) as SequenceSlots);
    case 'comparison':
      return pickVariant(comparison, comparison.slots.parse(frame.slots) as ComparisonSlots);
    case 'quantity':
      return pickVariant(quantity, quantity.slots.parse(frame.slots) as QuantitySlots);
    case 'hierarchy':
      return pickVariant(hierarchy, hierarchy.slots.parse(frame.slots) as HierarchySlots);
  }
}

/** Content text only: badges carry structural numbers (step index), not facts. */
function textsOf(node: TreeNode): string[] {
  if (node.type === 'text') return [node.value];
  if (!('children' in node)) return [];
  return node.children.flatMap((child) => textsOf(child));
}

function numbersOf(value: string): number[] {
  return [...value.matchAll(/\d[\d\s\u00a0]*/gu)].map((match) =>
    Number(match[0].replace(/[\s\u00a0]/gu, '')),
  );
}

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/[.?!…]+$/u, '');
}

/** Plan-level rules: facts used once, three distinct relations, a title is not a reply. */
function planIssues(plan: Plan, topic: Topic): string[] {
  const issues: string[] = [];
  const owner = new Map<number, string>();

  for (const frame of plan.frames) {
    for (const index of frame.facts) {
      if (index < 0 || index >= topic.facts.length) {
        issues.push(`${frame.id}: факт #${String(index + 1)} вне списка`);
        continue;
      }
      const previous = owner.get(index);
      if (previous !== undefined) {
        issues.push(`факт #${String(index + 1)} повторён в кадрах ${previous} и ${frame.id}`);
      } else {
        owner.set(index, frame.id);
      }
    }
  }

  const missing = topic.facts.map((_, index) => index).filter((index) => !owner.has(index));
  if (missing.length > 0) {
    issues.push(`факты не использованы: ${missing.map((index) => `#${String(index + 1)}`).join(', ')}`);
  }

  const relations = new Set(plan.frames.map((frame) => frame.relation));
  if (relations.size < 3) {
    issues.push(`нужно 3 разных отношения, выбрано ${String(relations.size)}`);
  }

  for (const frame of plan.frames) {
    if (frame.relation !== 'dialogue') continue;
    const parsed = dialogue.slots.safeParse(frame.slots);
    if (!parsed.success) continue;
    const title = normalize(parsed.data.title);
    if (parsed.data.messages.some((message) => normalize(message.text) === title)) {
      issues.push(`${frame.id}: заголовок дословно повторяет реплику`);
    }
  }

  return issues;
}

/** Plan rules plus what only the built trees can show: fit, extras, lost numbers. */
function validatePlan(plan: Plan, topic: Topic): string[] {
  const issues = planIssues(plan, topic);
  const found: number[] = [];
  const frameNumbers: number[][] = [];
  const factNumbers = topic.facts.map((fact) => numbersOf(fact));

  for (const frame of plan.frames) {
    try {
      const composed = composeFrame(frame);
      if (composed.tree === null) {
        issues.push(`${frame.id}: no variant fits (${composed.issues.join(' | ')})`);
        continue;
      }
      const numbers = textsOf(composed.tree).flatMap((value) => numbersOf(value));
      found.push(...numbers);
      frameNumbers.push(numbers);

      const extras = numbers.filter((value) => !topic.expectedNumbers.includes(value));
      if (extras.length > 0) {
        issues.push(`${frame.id}: числа вне списка: ${extras.join(', ')}`);
      }

      const allowed = new Set(frame.facts.flatMap((index) => factNumbers[index] ?? []));
      const foreign = numbers.filter((value) => !allowed.has(value));
      if (foreign.length > 0) {
        issues.push(`${frame.id}: числа не из своих фактов: ${foreign.join(', ')}`);
      }
    } catch (error: unknown) {
      issues.push(`${frame.id}: ${describe(error)}`);
    }
  }

  const lost = topic.expectedNumbers.filter((value) => !found.includes(value));
  if (lost.length > 0) issues.push(`числа потеряны: ${lost.join(', ')}`);

  for (const value of topic.expectedNumbers) {
    if (frameNumbers.filter((numbers) => numbers.includes(value)).length > 1) {
      issues.push(`число ${String(value)} повторено между кадрами`);
    }
  }

  return issues;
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

function describe(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join('.') || '$'}: ${issue.message}`)
      .join('; ');
  }
  return error instanceof Error ? error.message : String(error);
}

interface TopicResult {
  readonly topic: string;
  readonly frames: number;
  readonly costUsd: number;
  readonly relations: Record<string, number>;
  readonly validationIssues: string[];
  readonly missingNumbers: number[];
  readonly repeatedNumbers: number[];
  readonly report: unknown[];
  readonly error?: string;
}

async function runTopic(
  topic: Topic,
  client: ReturnType<typeof createDeepSeekJsonClient> | null,
  rates: { input: number; output: number },
): Promise<TopicResult> {
  const dir = `${OUT}/${topic.slug}`;
  await mkdir(dir, { recursive: true });

  let cost = 0;
  let plan: Plan | null = null;
  let planError = '';

  if (REPLAY) {
    plan = planSchema.parse(JSON.parse(await readFile(`${dir}/plan.json`, 'utf8')) as unknown);
  } else {
    if (client === null) throw new Error('client is required outside replay mode');
    for (let attempt = 1; attempt <= ATTEMPTS && plan === null; attempt += 1) {
      try {
        const response = await withRetry(() =>
          client.complete({
            system: planSystem(topic),
            user: `Тема: ${topic.title}\n\nФакты:\n${topic.facts.map((fact) => `- ${fact}`).join('\n')}${
              planError === '' ? '' : `\n\nПрошлый план отклонён: ${planError}. Исправь.`
            }`,
            temperature: TEMPERATURE,
          }),
        );

        cost +=
          (response.usage.promptTokens / 1_000_000) * rates.input +
          (response.usage.completionTokens / 1_000_000) * rates.output;

        const raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
        await writeFile(`${dir}/plan-attempt-${String(attempt)}.raw.json`, raw, 'utf8');

        const parsed = planSchema.parse(parseJsonResponse(raw));
        const problems = validatePlan(parsed, topic);
        if (problems.length > 0) {
          planError = problems.join('; ');
          continue;
        }

        plan = parsed;
      } catch (error: unknown) {
        planError = describe(error);
      }
    }
  }

  if (plan === null) throw new Error(`${topic.slug}: plan: ${planError}`);

  const validationIssues = validatePlan(plan, topic);

  await writeFile(`${dir}/plan.json`, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');

  const scenes: unknown[] = [];
  const report: Array<{
    id: string;
    relation: RelationName;
    variant: string | null;
    facts: number[];
    numbers: number[];
    extras: number[];
  }> = [];
  const foundNumbers: number[] = [];
  const relations: Record<string, number> = {};

  for (const frame of plan.frames) {
    const composed = composeFrame(frame);
    if (composed.tree === null) throw new Error(`${frame.id}: ${composed.issues.join(' | ')}`);
    const tree = composed.tree;

    const numbers = textsOf(tree).flatMap((value) => numbersOf(value));
    foundNumbers.push(...numbers);
    const extras = numbers.filter((value) => !topic.expectedNumbers.includes(value));
    relations[frame.relation] = (relations[frame.relation] ?? 0) + 1;

    await mkdir(`${dir}/${frame.id}`, { recursive: true });
    await writeFile(`${dir}/${frame.id}/tree.json`, `${JSON.stringify(tree, null, 2)}\n`, 'utf8');

    report.push({
      id: frame.id,
      relation: frame.relation,
      variant: composed.variant,
      facts: frame.facts,
      numbers,
      extras,
    });

    scenes.push({
      id: frame.id,
      device: 'tree',
      durationSec: 4,
      revealSec: 0.4,
      narration: frame.narration,
      themeId: 'studio-dark',
      tree,
      ...(frame.relation === 'dialogue' ? { frame: 'chat' as const } : {}),
    });

    console.log(
      `${topic.slug}/${frame.id}: ${frame.relation}/${String(composed.variant)} numbers=[${numbers.join(', ')}] extras=[${extras.join(', ')}]`,
    );
  }

  const missing = topic.expectedNumbers.filter((value) => !foundNumbers.includes(value));
  const byFrame = report.map((entry) => entry.numbers);
  const repeated = topic.expectedNumbers.filter(
    (value) => byFrame.filter((numbers) => numbers.includes(value)).length > 1,
  );

  await writeFile(
    `${dir}/episode.json`,
    `${JSON.stringify({ schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes }, null, 2)}\n`,
    'utf8',
  );
  await writeFile(
    `${dir}/summary.json`,
    `${JSON.stringify(
      {
        topic: topic.slug,
        frames: plan.frames.length,
        costUsd: cost,
        expectedNumbers: topic.expectedNumbers,
        validationIssues,
        missingNumbers: missing,
        repeatedNumbers: repeated,
        relations,
        report,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(
    `${topic.slug}: frames=${String(plan.frames.length)} relations=${JSON.stringify(relations)} missing=[${missing.join(', ')}] repeated=[${repeated.join(', ')}] issues=${validationIssues.length} $${cost.toFixed(4)}`,
  );

  return {
    topic: topic.slug,
    frames: plan.frames.length,
    costUsd: cost,
    relations,
    validationIssues,
    missingNumbers: missing,
    repeatedNumbers: repeated,
    report,
  };
}

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
  const config = parseDeepSeekSvgEnv(process.env);
  const client = REPLAY
    ? null
    : createDeepSeekJsonClient({
        apiKey: config.apiKey,
        ...(config.model === undefined ? {} : { model: config.model }),
        maxTokens: 4000,
      });
  const rates = { input: config.rates.inputUsdPerMtok, output: config.rates.outputUsdPerMtok };

  await mkdir(OUT, { recursive: true });

  const results: TopicResult[] = [];
  let cost = 0;

  const topics = ONLY_TOPIC === undefined ? TOPICS : TOPICS.filter((topic) => topic.slug === ONLY_TOPIC);
  if (topics.length === 0) throw new Error(`unknown topic: ${String(ONLY_TOPIC)}`);

  for (const topic of topics) {
    try {
      const result = await runTopic(topic, client, rates);
      results.push(result);
      cost += result.costUsd;
    } catch (error: unknown) {
      const message = describe(error);
      console.error(`${topic.slug}: FAILED ${message}`);
      await mkdir(`${OUT}/${topic.slug}`, { recursive: true });
      await writeFile(
        `${OUT}/${topic.slug}/failure.json`,
        `${JSON.stringify({ topic: topic.slug, at: new Date().toISOString(), error: message }, null, 2)}\n`,
        'utf8',
      );
      results.push({
        topic: topic.slug,
        frames: 0,
        costUsd: 0,
        relations: {},
        validationIssues: [message],
        missingNumbers: [],
        repeatedNumbers: [],
        report: [],
        error: message,
      });
    }
  }

  const totals: Record<string, number> = {};
  for (const result of results) {
    for (const [relation, count] of Object.entries(result.relations)) {
      totals[relation] = (totals[relation] ?? 0) + count;
    }
  }

  await writeFile(
    `${OUT}/summary.json`,
    `${JSON.stringify(
      {
        topics: results.length,
        frames: results.reduce((sum, result) => sum + result.frames, 0),
        costUsd: cost,
        relations: totals,
        results,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  console.log(`series: topics=${String(results.length)} $${cost.toFixed(4)} relations=${JSON.stringify(totals)}`);
}

void main();
