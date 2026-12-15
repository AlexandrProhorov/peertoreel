import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintMeasurements } from '../lint/rules.js';
import { measureUiEpisode } from '../lint/render.js';
import type { Violation } from '../lint/measure.js';
import { uiEpisodeSchema, type UiEpisode } from '../spec.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import type { UiThemeId } from '../scene-kit/themes.js';
import { SCENE_FPS } from '../../video-target.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const renderWorkerDir = path.resolve(here, '../../..');
export const labDir = path.resolve(renderWorkerDir, 'lab/beat');
export const repoRoot = path.resolve(renderWorkerDir, '../..');

export interface ParsedEnv {
  readonly DEEPSEEK_API_KEY?: string;
  readonly LLM_BASE_URL?: string;
  readonly LLM_MODEL?: string;
}

export function parseEnv(text: string): ParsedEnv {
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

export async function loadCredentials(): Promise<ParsedEnv & { DEEPSEEK_API_KEY: string }> {
  const env = parseEnv(await readFile(path.join(repoRoot, '.env'), 'utf8'));
  if (env.DEEPSEEK_API_KEY === undefined) throw new Error('DEEPSEEK_API_KEY is missing in repo .env');
  return { ...env, DEEPSEEK_API_KEY: env.DEEPSEEK_API_KEY };
}

/** Pick the next versioned stem so an existing render is never overwritten. */
export async function nextRenderStem(renderDir: string, baseStem: string): Promise<string> {
  const existing = await readdir(renderDir);
  let maxVersion = 0;
  for (const name of existing) {
    if (name === `${baseStem}-episode.json`) maxVersion = Math.max(maxVersion, 1);
    const match = new RegExp(`^${baseStem}-v(\\d+)-episode\\.json$`, 'u').exec(name);
    if (match?.[1] !== undefined) maxVersion = Math.max(maxVersion, Number(match[1]));
  }
  const version = maxVersion + 1;
  return version === 1 ? baseStem : `${baseStem}-v${String(version)}`;
}

export function optionValue(name: string): string | undefined {
  const inline = process.argv.find((argument) => argument.startsWith(`${name}=`));
  if (inline !== undefined) return inline.slice(name.length + 1);
  const index = process.argv.indexOf(name);
  if (index < 0) return undefined;
  return process.argv[index + 1];
}

export async function readPrompt(name: string): Promise<string> {
  return readFile(path.join(labDir, 'prompts', name), 'utf8');
}

export interface ChatResult {
  readonly content: string;
  readonly usage: { readonly prompt: number; readonly completion: number };
}

export async function chat(
  env: ParsedEnv & { DEEPSEEK_API_KEY: string },
  system: string,
  user: string,
  think: boolean,
  maxTokens = 6000,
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
      max_tokens: think ? 12000 : maxTokens,
      stream: false,
    }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`HTTP ${String(response.status)}: ${text.slice(0, 500)}`);
  const payload = JSON.parse(text) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  return {
    content: payload.choices?.[0]?.message?.content ?? '',
    usage: {
      prompt: payload.usage?.prompt_tokens ?? 0,
      completion: payload.usage?.completion_tokens ?? 0,
    },
  };
}

export function parseJson(content: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(content);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export interface BeatSceneInput {
  readonly id: string;
  readonly themeId: UiThemeId;
  readonly tree: TreeNode;
  readonly narration: string;
  readonly durationSec?: number;
}

export function beatScene(input: BeatSceneInput): UiEpisode['scenes'][number] {
  return {
    id: input.id,
    device: 'tree',
    anchor: 'auto',
    scale: 'full',
    zoom: 1,
    align: 'start',
    durationSec: input.durationSec ?? 4,
    revealSec: 0.4,
    narration: input.narration,
    themeId: input.themeId,
    tree: input.tree,
  };
}

export function makeEpisode(scenes: readonly UiEpisode['scenes'][number][]): UiEpisode {
  return uiEpisodeSchema.parse({
    schemaVersion: 1,
    themeId: 'studio-dark',
    captions: false,
    speech: [],
    scenes,
  });
}

export interface LintOutcome {
  readonly ok: boolean;
  readonly violations: readonly Violation[];
  readonly probeErrors: readonly string[];
}

export async function measureEpisode(episode: UiEpisode, outDir: string): Promise<LintOutcome> {
  const measured = await measureUiEpisode({ episode, policy: 'settled', outDir });
  const violations = lintMeasurements(measured.measurements);
  const errors = violations.filter((violation) => violation.severity === 'error');
  return {
    ok: measured.errors.length === 0 && errors.length === 0,
    violations,
    probeErrors: measured.errors,
  };
}

export function lintProblems(outcome: LintOutcome): string[] {
  return [
    ...outcome.probeErrors.map((item) => `- [probe] ${item}`),
    ...outcome.violations
      .filter((violation) => violation.severity === 'error')
      .map((violation) => `- [${violation.rule}] ${violation.element}: ${violation.message}`),
  ];
}

export function stillFrames(scenes: readonly { durationSec: number }[], fps = SCENE_FPS): number[] {
  let cursor = 0;
  const frames: number[] = [];
  for (const scene of scenes) {
    const count = Math.max(1, Math.round(scene.durationSec * fps));
    frames.push(cursor + Math.round(count * 0.75));
    cursor += count;
  }
  return frames;
}
