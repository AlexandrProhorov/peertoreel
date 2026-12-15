import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { SCENE_FPS } from '../../video-target.js';
import {
  architectPlanSchema,
  assembleBeatPlan,
  checkArchitectPlan,
  detailerBlocksSchema,
  normalizeArchitectPlan,
  type ArchitectPlan,
} from '../scene-kit/beats/architect.js';
import { compileBeat } from '../scene-kit/beats/compile.js';
import { lintMeasurements } from '../lint/rules.js';
import { measureUiEpisode } from '../lint/render.js';
import { uiEpisodeSchema } from '../spec.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import { UI_THEME_IDS, type UiThemeId } from '../scene-kit/themes.js';

/**
 * Beat pipeline lab: Architect (LLM) -> Detailer (LLM) -> Builder (deterministic).
 * Writes one episode per brief under out/lab-beat/runs/<id>/.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const renderWorker = path.resolve(here, '../../..');
const labDir = path.resolve(renderWorker, 'lab/beat');
const repoRoot = path.resolve(renderWorker, '../..');

const briefSchema = z.object({
  id: z.string().min(1).max(64),
  thesis: z.string().min(1).max(300),
  object: z.string().min(1).max(120),
  facts: z.array(z.string().min(1).max(200)).min(2).max(10),
  themeHint: z.enum(UI_THEME_IDS).optional(),
  must: z.array(z.string().min(1).max(160)).max(8).default([]),
  never: z.array(z.string().min(1).max(160)).max(8).default([]),
});

type Brief = z.infer<typeof briefSchema>;

interface ParsedEnv {
  readonly DEEPSEEK_API_KEY?: string;
  readonly LLM_BASE_URL?: string;
  readonly LLM_MODEL?: string;
}

function parseEnv(text: string): ParsedEnv {
  const env: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
    if (match?.[1] !== undefined) env[match[1]] = (match[2] ?? '').replace(/^["']|["']$/g, '');
  }
  return {
    ...(env.DEEPSEEK_API_KEY === undefined ? {} : { DEEPSEEK_API_KEY: env.DEEPSEEK_API_KEY }),
    ...(env.LLM_BASE_URL === undefined ? {} : { LLM_BASE_URL: env.LLM_BASE_URL }),
    ...(env.LLM_MODEL === undefined ? {} : { LLM_MODEL: env.LLM_MODEL }),
  };
}

function optionValue(name: string): string | undefined {
  const inline = process.argv.find((argument) => argument.startsWith(`${name}=`));
  if (inline !== undefined) return inline.slice(name.length + 1);
  const index = process.argv.indexOf(name);
  if (index < 0) return undefined;
  return process.argv[index + 1];
}

async function readPrompt(name: string): Promise<string> {
  return readFile(path.join(labDir, 'prompts', name), 'utf8');
}

interface ChatResult {
  readonly content: string;
  readonly usage: { readonly prompt: number; readonly completion: number };
}

async function chat(
  env: Required<Pick<ParsedEnv, 'DEEPSEEK_API_KEY'>> & ParsedEnv,
  system: string,
  user: string,
  think: boolean,
): Promise<ChatResult> {
  const base = env.LLM_BASE_URL ?? 'https://api.deepseek.com';
  const model = env.LLM_MODEL ?? 'deepseek-flash';
  const response = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      response_format: { type: 'json_object' },
      thinking: { type: think ? 'enabled' : 'disabled' },
      temperature: 0.3,
      max_tokens: think ? 12000 : 6000,
      stream: false,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${String(response.status)}: ${text.slice(0, 500)}`);
  const payload = JSON.parse(text) as {
    choices?: { message?: { content?: string }; finish_reason?: string }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const content = payload.choices?.[0]?.message?.content ?? '';
  return {
    content,
    usage: {
      prompt: payload.usage?.prompt_tokens ?? 0,
      completion: payload.usage?.completion_tokens ?? 0,
    },
  };
}

function parseJson(content: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(content);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function issuesText(issues: readonly { level: string; rule: string; message: string }[]): string {
  return issues.map((issue) => `- [${issue.rule}] ${issue.message}`).join('\n');
}

async function main(): Promise<void> {
  const think = process.argv.includes('--think');
  const briefArg = optionValue('--brief') ?? 'spam-calls';
  const briefPath = briefArg.endsWith('.json')
    ? path.resolve(process.cwd(), briefArg)
    : path.join(labDir, 'briefs', `${briefArg}.brief.json`);
  const outDir = optionValue('--out') ?? path.join(renderWorker, 'out/lab-beat/runs');

  const env = parseEnv(await readFile(path.join(repoRoot, '.env'), 'utf8'));
  if (env.DEEPSEEK_API_KEY === undefined) throw new Error('DEEPSEEK_API_KEY is missing in repo .env');
  const credentials = { ...env, DEEPSEEK_API_KEY: env.DEEPSEEK_API_KEY };

  const brief: Brief = briefSchema.parse(JSON.parse(await readFile(briefPath, 'utf8')) as unknown);
  const briefJson = JSON.stringify(brief, null, 2);

  const architectSystem = await readPrompt('architect-system.md');
  const architectUserTemplate = await readPrompt('architect-user.md');
  const detailerSystem = await readPrompt('detailer-system.md');
  const detailerUserTemplate = await readPrompt('detailer-user.md');

  const startedAt = Date.now();
  const usage = { prompt: 0, completion: 0 };

  // --- Architect -----------------------------------------------------------
  const architectUser = architectUserTemplate
    .replace('{{brief}}', briefJson)
    .replace('{{id}}', brief.id);
  let architect: ArchitectPlan | null = null;
  let architectContent = '';
  let problems = '';
  for (let attempt = 1; attempt <= 3 && architect === null; attempt += 1) {
    const user = problems.length === 0 ? architectUser : `${architectUser}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(credentials, architectSystem, user, think);
    architectContent = result.content;
    usage.prompt += result.usage.prompt;
    usage.completion += result.usage.completion;
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') {
      throw new Error(`plan-gap: ${String(raw.missing ?? 'unknown')}`);
    }
    const parsed = architectPlanSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    const repaired = normalizeArchitectPlan(parsed.data);
    const issues = checkArchitectPlan(repaired.plan);
    const errors = issues.filter((issue) => issue.level === 'error');
    if (errors.length > 0 || repaired.plan.shelves.length === 0) {
      problems = issuesText(errors.length > 0 ? errors : [{ level: 'error', rule: 'repair', message: 'plan became invalid' }]);
      continue;
    }
    for (const repair of repaired.repairs) console.log(`  [repair] ${repair}`);
    for (const issue of issues) console.log(`  [${issue.level}] ${issue.rule}: ${issue.message}`);
    architect = repaired.plan;
  }
  if (architect === null) {
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, `${brief.id}.architect-failed.log`), architectContent, 'utf8');
    throw new Error(`architect failed for ${brief.id}; see ${path.join(outDir, `${brief.id}.architect-failed.log`)}`);
  }

  // --- Detailer ------------------------------------------------------------
  const blockIndices = architect.shelves
    .map((shelf, index) => (shelf.role === 'block' ? String(index) : null))
    .filter((value): value is string => value !== null);
  const detailerUserBase = detailerUserTemplate
    .replace('{{brief}}', briefJson)
    .replace('{{plan}}', JSON.stringify(architect, null, 2))
    .replace('{{shelfIndices}}', blockIndices.join(', '));

  const themeId: UiThemeId = architect.themeId;
  const buildEpisode = (compiled: ReturnType<typeof compileBeat>) => ({
    schemaVersion: 1,
    themeId,
    captions: false,
    speech: [],
    scenes: [
      {
        id: brief.id,
        device: 'tree' as const,
        anchor: 'auto' as const,
        scale: 'full' as const,
        zoom: 1,
        align: 'start' as const,
        durationSec: 3,
        revealSec: 0.4,
        narration: brief.thesis,
        themeId,
        tree: compiled.tree,
      },
    ],
  });

  const runDir = path.join(outDir, brief.id);
  const lintDir = path.join(runDir, 'lint');

  let blocks: Record<string, TreeNode> | null = null;
  let beatPlan: ReturnType<typeof assembleBeatPlan> | null = null;
  let compiled: ReturnType<typeof compileBeat> | null = null;
  let lintReport: string[] = [];
  let detailerContent = '';
  problems = '';
  for (let attempt = 1; attempt <= 4 && blocks === null; attempt += 1) {
    const user = problems.length === 0 ? detailerUserBase : `${detailerUserBase}\n\nПрошлый ответ не прошёл проверку (включая замер DOM):\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(credentials, detailerSystem, user, think);
    detailerContent = result.content;
    usage.prompt += result.usage.prompt;
    usage.completion += result.usage.completion;
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') {
      throw new Error(`plan-gap: ${String(raw.missing ?? 'unknown')} (detailer)`);
    }
    const parsed = detailerBlocksSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues
        .slice(0, 8)
        .map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`)
        .join('\n');
      continue;
    }
    try {
      const candidatePlan = assembleBeatPlan(architect, parsed.data.blocks);
      const candidateCompiled = compileBeat(candidatePlan);
      const candidateEpisode = uiEpisodeSchema.parse(buildEpisode(candidateCompiled));
      const measured = await measureUiEpisode({ episode: candidateEpisode, policy: 'settled', outDir: lintDir });
      const violations = lintMeasurements(measured.measurements);
      const errors = violations.filter((violation) => violation.severity === 'error');
      if (measured.errors.length > 0 || errors.length > 0) {
        problems = [
          ...measured.errors.map((item) => `- [probe] ${item}`),
          ...errors.map((violation) => `- [${violation.rule}] ${violation.element}: ${violation.message}`),
        ].join('\n');
        console.log(`  [lint attempt ${String(attempt)}] ${String(errors.length)} error(s); sending back to detailer`);
        continue;
      }
      blocks = parsed.data.blocks;
      beatPlan = candidatePlan;
      compiled = candidateCompiled;
      lintReport = violations.map((violation) => `[${violation.severity}] ${violation.rule} ${violation.element}: ${violation.message}`);
      for (const line of lintReport) console.log(`  [lint] ${line}`);
    } catch (error: unknown) {
      problems = error instanceof Error ? error.message.split('; ').map((item) => `- ${item}`).join('\n') : String(error);
    }
  }
  if (blocks === null || beatPlan === null || compiled === null) {
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, `${brief.id}.detailer-failed.log`), detailerContent, 'utf8');
    throw new Error(`detailer failed for ${brief.id}; see ${path.join(outDir, `${brief.id}.detailer-failed.log`)}`);
  }

  // --- Builder (deterministic) ---------------------------------------------
  const episode = buildEpisode(compiled);
  await mkdir(runDir, { recursive: true });
  await writeFile(path.join(runDir, 'architect.json'), `${JSON.stringify(architect, null, 2)}\n`, 'utf8');
  await writeFile(path.join(runDir, 'blocks.json'), `${JSON.stringify({ blocks }, null, 2)}\n`, 'utf8');
  await writeFile(path.join(runDir, 'beat-plan.json'), `${JSON.stringify(beatPlan, null, 2)}\n`, 'utf8');
  await writeFile(path.join(runDir, 'episode.json'), `${JSON.stringify(episode, null, 2)}\n`, 'utf8');
  await writeFile(path.join(runDir, 'lint.json'), `${JSON.stringify({ violations: lintReport, ok: true }, null, 2)}\n`, 'utf8');

  const still = Math.round(3 * SCENE_FPS * 0.75);
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`beat-pipeline ${think ? 'think' : 'normal'} / ${brief.id}: ${seconds}s`);
  console.log(`usage: prompt=${String(usage.prompt)} completion=${String(usage.completion)} total=${String(usage.prompt + usage.completion)}`);
  console.log(`theme: ${themeId}; thesis: ${compiled.thesis.token} (${String(Math.round(compiled.thesis.maxLineWidth))}px)`);
  for (const [index, shelf] of compiled.shelves.entries()) {
    const role = architect.shelves[index]?.role ?? shelf.role;
    console.log(`  shelf ${String(index)} ${role}: ${String(Math.round(shelf.top * 100))}%..${String(Math.round((shelf.top + shelf.height) * 100))}%`);
  }
  console.log(`episode: ${path.join(runDir, 'episode.json')}`);
  console.log(
    `stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${path.relative(renderWorker, path.join(runDir, 'episode.json')).replaceAll('\\', '/')} --out ${path.relative(renderWorker, path.join(runDir, 'render')).replaceAll('\\', '/')} --stills ${String(still)} --stills-only`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
