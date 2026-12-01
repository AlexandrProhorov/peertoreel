import { createDeepSeekJsonClient } from '@peertoreel/providers';
import { config as loadEnv } from 'dotenv';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { setTimeout as delay } from 'node:timers/promises';
import { parseDeepSeekSvgEnv } from './src/provider-config.js';
import { frameIssues } from './src/ui-demo/scene-kit/tree/frames.js';
import {
  isLeafNode,
  treeIssues,
  treeNodeSchema,
  treeVariationSchema,
  type TreeNode,
  type TreeVariation,
} from './src/ui-demo/scene-kit/tree/schema.js';
import { parseJsonResponse } from './src/ui-demo/tolerant-json.js';

/**
 * Laboratory: can the model build a frame as a layout tree?
 *
 * No coordinates exist in the grammar; containers own spacing. Two topics ×
 * two independent calls each, temperature high enough to see whether frames
 * differ. Draw and the old pixel spec are not involved.
 */

const OUT = 'out/lab-tree-2026-11-28';
const RUNS = 2;
const ATTEMPTS = 2;
const TEMPERATURE = 0.85;

const TOPICS = [
  {
    id: 'chat',
    frame: 'chat' as const,
    title: 'Переписка с поддержкой',
    brief:
      'Клиент пишет в поддержку: «Почему списали 990 ₽?». Поддержка отвечает: «Это второй месяц подписки, первый был бесплатным». Клиент: «Понял». Показать как переписку в чате.',
  },
  {
    id: 'pushes',
    frame: 'push-list' as const,
    title: 'Список пуш-уведомлений',
    brief:
      'Показать три пуш-уведомления: «Покупка 100 ₽», «Списание за подписку 990 ₽», «Заказ доставлен». Список идёт сверху вниз.',
  },
] as const;

const SYSTEM = `Ты собираешь один кадр вертикального видео 1080×1920 из дерева блоков.
Координат нет: положение задают контейнеры, отступы — только из шкалы 0, 4, 8, 12, 16, 24, 32, 48, 64.

Контейнеры раскладки:
- stack: дети сверху вниз. Поля: padding, gap, align (start|center|end|stretch), justify (start|center|end|between), grow (1..10), width (fit|fill), maxWidth (25|50|75|100), children.
- row: дети слева направо. Те же поля.
- grid: равные колонки. Дополнительно columns (1..4); остальные поля те же.
- overlay: слой поверх кадра. Поле place (top|center|bottom).

Элементы:
- card: поверхность с внутренней раскладкой. Поля layout (stack|row), padding, gap, align, justify, width, maxWidth, fill (ink|muted|accent|accentInk|surface|surfaceInk|background), radius (0..64), role (bubble).
- text: value, token (display|headline|card|body|caption), color (те же роли), align (left|center|right), maxLines (1..8), role (title).
  Лимиты длины: display ≤ 24, headline ≤ 40, card ≤ 56, body ≤ 180, caption ≤ 40 символов.
- badge: value (до 40), tone (accent|surface).
- icon: name (owl|panda|ledger|candy|crystal-ball|framed-picture|airplane|envelope|coin|full-moon|red-heart) или emoji, size (16..160).
- line: color (те же роли), thickness (1..8).

Цвета — только роли темы, hex-коды запрещены; fill у card — тоже роль темы.

Правила:
- корень — stack с grow 1; фон кадра уже есть;
- глубина дерева не больше 5, детей в контейнере 1..21;
- margin нет: только padding и gap контейнера;
- width: fit — по контенту, fill — на всё доступное место; maxWidth — доля родителя в процентах. Ширину задают контейнеры (stack, row, grid, card), у text и badge её нет;
- maxLines — жёсткий лимит строк у текста; ставь его в пузырях и карточках, чтобы длинная фраза не расползалась;
- пузырь чата — card с role bubble, side (start|end), width fit и maxWidth 75, текст внутри переносится; строка списка — card с width fill;
- не придумывай высоту, x, y — таких полей нет;
- текст короткий: кадр читают за две секунды;
- собери кадр под смысл: чат — пузыри по сторонам, список пушей — вертикальные карточки.

Контракты кадров (их проверит валидатор):
- chat: заголовок — text с role title вне пузырей; 2–5 пузырей: card с role bubble, у каждого side и maxWidth ≤ 75; минимум один пузырь side end.
- push-list: 2–4 карточки, каждая width fill, в каждой хотя бы один текст.
- comparison: ровно один ряд из двух карточек, одна из них акцентная.

Необязательный variation — твой выбор внутри контракта:
- accentSide: left|right — на какой стороне акцентные пузыри;
- avatar: true|false — иконка внутри пузыря;
- titleAlign: left|center — выравнивание заголовка.
Если выбрал параметр, дерево должно ему соответствовать.

Ответ — только JSON {"variation": {...}, "tree": {...}}, без markdown. Variation можно опустить.`;

interface Result {
  readonly topic: string;
  readonly run: number;
  readonly retries: number;
  readonly hash: string;
  readonly nodes: number;
  readonly depth: number;
  readonly costUsd: number;
}

async function withRetry<T>(call: () => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await call();
    } catch (error: unknown) {
      last = error;
      if (attempt === 3) throw error;
      await delay(400 * attempt);
    }
  }
  throw last;
}

function countNodes(node: TreeNode, depth = 1): { nodes: number; depth: number } {
  if (isLeafNode(node)) {
    return { nodes: 1, depth };
  }

  let nodes = 1;
  let deepest = depth;
  for (const child of node.children) {
    const summary = countNodes(child, depth + 1);
    nodes += summary.nodes;
    deepest = Math.max(deepest, summary.depth);
  }
  return { nodes, depth: deepest };
}

async function main(): Promise<void> {
  loadEnv({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });
  const config = parseDeepSeekSvgEnv(process.env);
  const client = createDeepSeekJsonClient({
    apiKey: config.apiKey,
    ...(config.model === undefined ? {} : { model: config.model }),
    maxTokens: 3000,
  });

  await mkdir(OUT, { recursive: true });

  const results: Result[] = [];
  const scenes: unknown[] = [];
  let cost = 0;

  for (const topic of TOPICS) {
    for (let run = 1; run <= RUNS; run += 1) {
      const dir = path.join(OUT, `${topic.id}-${String(run)}`);
      await mkdir(dir, { recursive: true });

      let tree: TreeNode | null = null;
      let variation: TreeVariation = {};
      let retries = 0;
      let lastError = '';

      for (let attempt = 1; attempt <= ATTEMPTS && tree === null; attempt += 1) {
        try {
          const response = await withRetry(() =>
            client.complete({
              system: SYSTEM,
              user: `Тема: ${topic.title}\nКадр: ${topic.frame}\n\n${topic.brief}${
                lastError === '' ? '' : `\n\nПрошлый ответ отклонён: ${lastError}. Исправь.`
              }`,
              temperature: TEMPERATURE,
            }),
          );
          cost +=
            (response.usage.promptTokens / 1_000_000) * config.rates.inputUsdPerMtok +
            (response.usage.completionTokens / 1_000_000) * config.rates.outputUsdPerMtok;

          const raw = response.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/u, '$1');
          await writeFile(path.join(dir, `attempt-${String(attempt)}.raw.json`), raw, 'utf8');

          const parsed = parseJsonResponse(raw) as { tree?: unknown; variation?: unknown };
          variation = treeVariationSchema.parse(parsed.variation ?? {});
          tree = treeNodeSchema.parse(parsed.tree);
          const issues = [...treeIssues(tree), ...frameIssues(tree, topic.frame, variation)];
          if (issues.length > 0) {
            tree = null;
            throw new Error(issues.join('; '));
          }
          retries = attempt - 1;
        } catch (error: unknown) {
          lastError =
            error instanceof z.ZodError
              ? error.issues
                  .slice(0, 5)
                  .map((issue) => `${issue.path.join('.') || '$'}: ${issue.message}`)
                  .join('; ')
              : error instanceof Error
                ? error.message
                : String(error);
        }
      }

      if (tree === null) throw new Error(`${topic.id}/${String(run)}: ${lastError}`);

      await writeFile(path.join(dir, 'tree.json'), `${JSON.stringify(tree, null, 2)}\n`, 'utf8');

      const summary = countNodes(tree);
      const hash = createHash('sha256').update(JSON.stringify(tree)).digest('hex').slice(0, 12);

      results.push({
        topic: topic.id,
        run,
        retries,
        hash,
        nodes: summary.nodes,
        depth: summary.depth,
        costUsd: cost,
      });

      scenes.push({
        id: `${topic.id}-${String(run)}`,
        device: 'tree',
        frame: topic.frame,
        variation,
        durationSec: 5,
        revealSec: 1,
        narration: topic.title,
        themeId: 'studio-dark',
        tree,
      });

      console.log(
        `${topic.id}/${String(run)}: ${String(summary.nodes)} nodes, depth ${String(summary.depth)}, ` +
          `${String(retries)} retries, ${JSON.stringify(variation)}, sha ${hash}`,
      );
    }
  }

  await writeFile(
    `${OUT}/episode.json`,
    `${JSON.stringify({ schemaVersion: 1, themeId: 'studio-dark', captions: false, speech: [], scenes }, null, 2)}\n`,
    'utf8',
  );
  await writeFile(`${OUT}/summary.json`, `${JSON.stringify({ calls: results, costUsd: cost }, null, 2)}\n`, 'utf8');

  const pairs = TOPICS.map((topic) => {
    const [first, second] = results.filter((entry) => entry.topic === topic.id);
    return `${topic.id}: ${first?.hash === second?.hash ? 'identical' : 'different'}`;
  });
  console.log(`pairs: ${pairs.join(', ')}`);
  console.log(`written: ${OUT}/episode.json — $${cost.toFixed(4)}`);
}

void main();
