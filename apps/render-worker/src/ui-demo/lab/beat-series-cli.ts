import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  assembleBeatPlan,
  checkArchitectPlan,
  detailerBlocksSchema,
  normalizeArchitectPlan,
  type ArchitectPlan,
} from '../scene-kit/beats/architect.js';
import {
  architectFillSchema,
  beatBriefSchema,
  blockShelfIndices,
  composeArchitectPlan,
  criticSchema,
  requireArchetype,
  seriesBriefSchema,
  SeriesAssemblyError,
  type BeatBrief,
  type CriticResult,
  type SeriesBrief,
} from '../scene-kit/beats/series.js';
import { archetypeSkeleton } from '../scene-kit/beats/series.js';
import { seriesArchetypeOptions, type BeatArchetype } from '../scene-kit/beats/archetypes.js';
import { compileBeat, type CompiledBeat } from '../scene-kit/beats/compile.js';
import type { BeatPlan } from '../scene-kit/beats/plan.js';
import type { TreeNode } from '../scene-kit/tree/schema.js';
import {
  beatScene,
  chat,
  labDir,
  lintProblems,
  loadCredentials,
  makeEpisode,
  measureEpisode,
  optionValue,
  parseJson,
  readPrompt,
  renderWorkerDir,
  stillFrames,
} from './beat-shared.js';

/**
 * Multi-beat lab: code assigns archetypes (seeded shuffle-bag), Architect fills
 * theme/thesis/intents inside the assigned skeleton, Detailer fills blocks with
 * DOM lint feedback, Critic reviews the whole series, Builder compiles one
 * UiEpisode with N scenes.
 */

interface Usage {
  prompt: number;
  completion: number;
}

interface BeatResult {
  brief: BeatBrief;
  archetype: BeatArchetype;
  architect: ArchitectPlan;
  blocks: Record<string, TreeNode>;
  beatPlan: BeatPlan;
  compiled: CompiledBeat;
  lint: string[];
  usage: Usage;
}

interface Prompts {
  readonly fillSystem: string;
  readonly fillUser: string;
  readonly detailerSystem: string;
  readonly detailerUser: string;
  readonly criticSystem: string;
  readonly criticUser: string;
}

function addUsage(target: Usage, delta: Usage): void {
  target.prompt += delta.prompt;
  target.completion += delta.completion;
}

async function designBeat(
  brief: BeatBrief,
  archetypeOptions: readonly BeatArchetype[],
  notes: readonly string[],
  options: {
    readonly think: boolean;
    readonly credentials: Awaited<ReturnType<typeof loadCredentials>>;
    readonly prompts: Prompts;
    readonly outDir: string;
  },
): Promise<BeatResult> {
  const { think, credentials, prompts, outDir } = options;
  const usage: Usage = { prompt: 0, completion: 0 };
  const briefJson = JSON.stringify(brief, null, 2);
  const skeletonsJson = JSON.stringify(archetypeOptions.map((entry) => archetypeSkeleton(entry)), null, 2);

  // --- Architect fill ------------------------------------------------------
  const revisionBlock = notes.length === 0 ? '' : `Замечания Critic’а к этому биту:\n${notes.map((note) => `- ${note}`).join('\n')}\n`;
  const fillUserBase = prompts.fillUser
    .replace('{{brief}}', briefJson)
    .replace('{{archetypes}}', skeletonsJson)
    .replace('{{revision}}', revisionBlock);

  let architect: ArchitectPlan | null = null;
  let archetype: BeatArchetype | null = null;
  let problems = '';
  for (let attempt = 1; attempt <= 3 && architect === null; attempt += 1) {
    const user = problems.length === 0 ? fillUserBase : `${fillUserBase}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(credentials, prompts.fillSystem, user, think, 4000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap (${brief.id}): ${String(raw.missing ?? 'unknown')}`);
    const parsed = architectFillSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues.slice(0, 8).map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`).join('\n');
      continue;
    }
    const chosen = archetypeOptions.find((entry) => entry.id === parsed.data.archetypeId);
    if (chosen === undefined) {
      problems = `- [archetype] "${parsed.data.archetypeId}" is not among offered: ${archetypeOptions.map((entry) => entry.id).join(', ')}`;
      continue;
    }
    try {
      const composed = composeArchitectPlan(brief.id, chosen, parsed.data);
      const repaired = normalizeArchitectPlan(composed);
      const issues = checkArchitectPlan(repaired.plan);
      const errors = issues.filter((issue) => issue.level === 'error');
      if (errors.length > 0) {
        problems = errors.map((issue) => `- [${issue.rule}] ${issue.message}`).join('\n');
        continue;
      }
      for (const repair of repaired.repairs) console.log(`  [${brief.id}] repair: ${repair}`);
      architect = repaired.plan;
      archetype = chosen;
    } catch (error: unknown) {
      problems = error instanceof SeriesAssemblyError
        ? error.issues.map((issue) => `- ${issue}`).join('\n')
        : error instanceof Error ? error.message : String(error);
    }
  }
  if (architect === null || archetype === null) throw new Error(`architect-fill failed for ${brief.id}:\n${problems}`);

  // --- Detailer with DOM lint loop -----------------------------------------
  const indices = blockShelfIndices(archetype);
  const detailerBase = prompts.detailerUser
    .replace('{{brief}}', briefJson)
    .replace('{{plan}}', JSON.stringify(architect, null, 2))
    .replace('{{shelfIndices}}', indices.join(', '));

  let accepted: { blocks: Record<string, TreeNode>; beatPlan: BeatPlan; compiled: CompiledBeat; lint: string[] } | null = null;
  problems = '';
  for (let attempt = 1; attempt <= 4 && accepted === null; attempt += 1) {
    const user = problems.length === 0 ? detailerBase : `${detailerBase}\n\nПрошлый ответ не прошёл проверку (включая замер DOM):\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(credentials, prompts.detailerSystem, user, think, 6000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    if (raw.error === 'plan-gap') throw new Error(`plan-gap detailer (${brief.id}): ${String(raw.missing ?? 'unknown')}`);
    const parsed = detailerBlocksSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues.slice(0, 8).map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`).join('\n');
      continue;
    }
    try {
      const candidatePlan = assembleBeatPlan(architect, parsed.data.blocks);
      const candidateCompiled = compileBeat(candidatePlan);
      const episode = makeEpisode([
        beatScene({ id: brief.id, themeId: architect.themeId, tree: candidateCompiled.tree, narration: brief.thesis }),
      ]);
      const outcome = await measureEpisode(episode, path.join(outDir, `${brief.id}-lint`));
      if (!outcome.ok) {
        problems = lintProblems(outcome).join('\n');
        console.log(`  [${brief.id}] lint attempt ${String(attempt)}: ${String(problems.split('\n').length)} issue(s), back to detailer`);
        continue;
      }
      const lint = outcome.violations.map((violation) => `[${violation.severity}] ${violation.rule} ${violation.element}: ${violation.message}`);
      for (const line of lint) console.log(`  [${brief.id}] lint: ${line}`);
      accepted = { blocks: parsed.data.blocks, beatPlan: candidatePlan, compiled: candidateCompiled, lint };
    } catch (error: unknown) {
      problems = error instanceof Error ? error.message.split('; ').map((item) => `- ${item}`).join('\n') : String(error);
    }
  }
  if (accepted === null) throw new Error(`detailer failed for ${brief.id}:\n${problems}`);

  return {
    brief,
    archetype,
    architect,
    blocks: accepted.blocks,
    beatPlan: accepted.beatPlan,
    compiled: accepted.compiled,
    lint: accepted.lint,
    usage,
  };
}

async function runCritic(
  series: SeriesBrief,
  beats: readonly BeatResult[],
  options: {
    readonly think: boolean;
    readonly credentials: Awaited<ReturnType<typeof loadCredentials>>;
    readonly prompts: Prompts;
    readonly usage: Usage;
  },
): Promise<CriticResult> {
  const { think, credentials, prompts, usage } = options;
  const payload = JSON.stringify(
    beats.map((beat) => ({
      id: beat.brief.id,
      brief: { thesis: beat.brief.thesis, facts: beat.brief.facts, must: beat.brief.must, never: beat.brief.never },
      architect: { themeId: beat.architect.themeId, thesis: beat.architect.thesis, shelves: beat.architect.shelves },
    })),
    null,
    2,
  );
  const base = prompts.criticUser.replace('{{title}}', series.title).replace('{{beats}}', payload);
  let problems = '';
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const user = problems.length === 0 ? base : `${base}\n\nПрошлый ответ не прошёл проверку:\n${problems}\n\nВерни только исправленный JSON.`;
    const result = await chat(credentials, prompts.criticSystem, user, think, 3000);
    addUsage(usage, result.usage);
    const raw = parseJson(result.content);
    if (raw === null) {
      problems = '- [json] ответ не является JSON-объектом';
      continue;
    }
    const parsed = criticSchema.safeParse(raw);
    if (!parsed.success) {
      problems = parsed.error.issues.slice(0, 6).map((issue) => `- [schema] ${issue.path.join('.')}: ${issue.message}`).join('\n');
      continue;
    }
    return parsed.data;
  }
  return { verdict: 'accept', issues: [] };
}

async function main(): Promise<void> {
  const think = process.argv.includes('--think');
  const seriesArg = optionValue('--series') ?? 'spam-calls';
  const seriesPath = seriesArg.endsWith('.json') ? path.resolve(process.cwd(), seriesArg) : path.join(labDir, 'series', `${seriesArg}.series.json`);
  const seed = Number(optionValue('--seed') ?? 7);
  const durationSec = Number(optionValue('--duration') ?? 4);
  if (!Number.isFinite(seed)) throw new Error('--seed must be a number');
  if (!Number.isFinite(durationSec) || durationSec < 2 || durationSec > 12) throw new Error('--duration must be 2..12 seconds');
  const outRoot = optionValue('--out') ?? path.join(renderWorkerDir, 'out/lab-beat/series');

  const credentials = await loadCredentials();
  const series: SeriesBrief = seriesBriefSchema.parse(JSON.parse(await readFile(seriesPath, 'utf8')) as unknown);
  const prompts: Prompts = {
    fillSystem: await readPrompt('architect-fill-system.md'),
    fillUser: await readPrompt('architect-fill-user.md'),
    detailerSystem: await readPrompt('detailer-system.md'),
    detailerUser: await readPrompt('detailer-user.md'),
    criticSystem: await readPrompt('critic-system.md'),
    criticUser: await readPrompt('critic-user.md'),
  };

  const optionSets = seriesArchetypeOptions(series.beats.length, Math.trunc(seed));
  const plan = series.beats.map((brief, index) => ({
    brief: beatBriefSchema.parse(brief),
    options: (optionSets[index] ?? []).map((id) => requireArchetype(id)),
  }));
  console.log(`series ${series.id}: ${String(plan.length)} beat(s), seed ${String(seed)}`);
  for (const [index, entry] of plan.entries()) {
    console.log(`  ${String(index + 1)}. ${entry.brief.id}: [${entry.options.map((option) => option.id).join(', ')}]`);
  }

  const startedAt = Date.now();
  const totalUsage: Usage = { prompt: 0, completion: 0 };
  const seriesDir = path.join(outRoot, series.id);
  await mkdir(seriesDir, { recursive: true });

  let results: BeatResult[] = [];
  for (const entry of plan) {
    const beat = await designBeat(entry.brief, entry.options, [], { think, credentials, prompts, outDir: seriesDir });
    addUsage(totalUsage, beat.usage);
    results.push(beat);
    console.log(`  beat ${beat.brief.id}: archetype=${beat.archetype.id}, theme=${beat.architect.themeId}, thesis=${beat.compiled.thesis.token} (${String(Math.round(beat.compiled.thesis.maxLineWidth))}px), tokens=${String(beat.usage.prompt + beat.usage.completion)}`);
  }

  // --- Critic --------------------------------------------------------------
  let critic = await runCritic(series, results, { think, credentials, prompts, usage: totalUsage });
  console.log(`critic round 1: ${critic.verdict}${critic.issues.length > 0 ? ` (${String(critic.issues.length)} issue(s))` : ''}`);
  for (const issue of critic.issues) console.log(`  [${issue.kind}] ${issue.beatId}: ${issue.message}`);
  if (critic.verdict === 'revise') {
    const byBeat = new Map<string, string[]>();
    for (const issue of critic.issues) {
      const list = byBeat.get(issue.beatId) ?? [];
      list.push(`[${issue.kind}] ${issue.message}`);
      byBeat.set(issue.beatId, list);
    }
    const revised: BeatResult[] = [];
    for (const [index, entry] of plan.entries()) {
      const notes = byBeat.get(entry.brief.id);
      if (notes === undefined) {
        const existing = results[index];
        if (existing !== undefined) revised.push(existing);
        continue;
      }
      console.log(`  revising ${entry.brief.id}...`);
      const beat = await designBeat(entry.brief, entry.options, notes, { think, credentials, prompts, outDir: seriesDir });
      addUsage(totalUsage, beat.usage);
      revised.push(beat);
    }
    results = revised;
    critic = await runCritic(series, results, { think, credentials, prompts, usage: totalUsage });
    console.log(`critic round 2: ${critic.verdict}${critic.issues.length > 0 ? ` (${String(critic.issues.length)} issue(s))` : ''}`);
    for (const issue of critic.issues) console.log(`  [${issue.kind}] ${issue.beatId}: ${issue.message}`);
  }

  // --- Builder -------------------------------------------------------------
  const scenes = results.map((beat) =>
    beatScene({
      id: `${series.id}-${beat.brief.id}`,
      themeId: beat.architect.themeId,
      tree: beat.compiled.tree,
      narration: beat.brief.thesis,
      durationSec,
    }),
  );
  const episode = makeEpisode(scenes);
  const sceneFrames = scenes.map((scene) => Math.max(1, Math.round(scene.durationSec * 30)));
  const frames = stillFrames(scenes);

  await writeFile(path.join(seriesDir, 'episode.json'), `${JSON.stringify(episode, null, 2)}\n`, 'utf8');
  for (const beat of results) {
    const beatDir = path.join(seriesDir, 'beats', beat.brief.id);
    await mkdir(beatDir, { recursive: true });
    await writeFile(path.join(beatDir, 'architect.json'), `${JSON.stringify(beat.architect, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'blocks.json'), `${JSON.stringify({ blocks: beat.blocks }, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'beat-plan.json'), `${JSON.stringify(beat.beatPlan, null, 2)}\n`, 'utf8');
    await writeFile(path.join(beatDir, 'lint.json'), `${JSON.stringify({ violations: beat.lint, ok: true }, null, 2)}\n`, 'utf8');
  }
  await writeFile(
    path.join(seriesDir, 'series-report.json'),
    `${JSON.stringify(
      {
        id: series.id,
        title: series.title,
        seed: Math.trunc(seed),
        archetypes: results.map((beat) => ({ beatId: beat.brief.id, archetypeId: beat.archetype.id })),
        beats: results.map((beat) => ({
          id: beat.brief.id,
          archetype: beat.archetype.id,
          themeId: beat.architect.themeId,
          thesisToken: beat.compiled.thesis.token,
          thesisWidth: Math.round(beat.compiled.thesis.maxLineWidth),
          lint: beat.lint,
          usage: beat.usage,
        })),
        critic,
        totalUsage,
        frames: sceneFrames,
        durationSec: sceneFrames.reduce((sum, count) => sum + count, 0) / 30,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );

  const relativeEpisode = path.relative(renderWorkerDir, path.join(seriesDir, 'episode.json')).replaceAll('\\', '/');
  const relativeRender = path.relative(renderWorkerDir, path.join(seriesDir, 'render')).replaceAll('\\', '/');
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`beat-series ${think ? 'think' : 'normal'} / ${series.id}: ${seconds}s, tokens=${String(totalUsage.prompt + totalUsage.completion)}`);
  console.log(`episode: ${path.join(seriesDir, 'episode.json')}`);
  console.log(`stills: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out ${relativeRender} --stills ${frames.join(',')} --stills-only`);
  console.log(`video: pnpm --filter @peertoreel/render-worker ui:demo -- --input ${relativeEpisode} --out ${relativeRender} --stills ${frames.join(',')}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
